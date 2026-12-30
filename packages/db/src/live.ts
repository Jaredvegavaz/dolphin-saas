import { Client } from "pg";

/** `orders` covers orders, dishes, tables and kitchens; `print` covers the print queue. */
export const LIVE_TOPICS = ["orders", "print"] as const;
export type LiveTopic = (typeof LIVE_TOPICS)[number];

const PG_CHANNEL = "dolphin_live";
const RECONNECT_MS = 3_000;

interface Subscriber {
  locationId: string;
  topics: ReadonlySet<LiveTopic>;
  onChange: (topic: LiveTopic) => void;
  onListening: (listening: boolean) => void;
}

export interface LiveListener {
  subscribe: (subscriber: {
    locationId: string;
    topics: readonly LiveTopic[];
    onChange: (topic: LiveTopic) => void;
    /** Whether changes are really arriving. Until it says true, nothing will be announced. */
    onListening: (listening: boolean) => void;
  }) => () => void;
}

/**
 * `pg` reads `sslmode=require` as "also verify who signed the certificate", unlike PostgreSQL and
 * Prisma. Supabase signs its own, so listening failed while everything else worked. This gives
 * `require` its usual meaning: always encrypted. `verify-ca` and `verify-full` stay strict.
 */
export function toListenConnectionString(url: string | undefined): string | undefined {
  if (!url || !/[?&]sslmode=(require|prefer)(&|$)/.test(url)) return url;
  return url.includes("uselibpqcompat=") ? url : `${url}&uselibpqcompat=true`;
}

/**
 * One database connection per server process, shared by every open screen. It opens with the
 * first screen, closes with the last one, and costs nothing while nobody changes anything.
 */
export function createLiveListener(getConnectionString: () => string | undefined): LiveListener {
  const subscribers = new Set<Subscriber>();
  let client: Client | null = null;
  let listening = false;
  let failureReported = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function dispatch(payload: string | undefined) {
    const [topic, locationId] = (payload ?? "").split(":");
    for (const subscriber of [...subscribers]) {
      if (subscriber.locationId === locationId && subscriber.topics.has(topic as LiveTopic)) {
        subscriber.onChange(topic as LiveTopic);
      }
    }
  }

  function setListening(next: boolean) {
    if (listening === next) return;
    listening = next;
    for (const subscriber of [...subscribers]) subscriber.onListening(next);
  }

  /** Once per outage: a silent failure here left every screen waiting for its safety refresh. */
  function reportFailure(error: unknown) {
    if (failureReported) return;
    failureReported = true;
    const { code, message } = error as { code?: string; message?: string };
    console.error("Live notices are not arriving:", code ?? "", message ?? "");
  }

  function scheduleRetry() {
    if (retryTimer || subscribers.size === 0) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, RECONNECT_MS);
  }

  function drop(target: Client) {
    if (client !== target) return;
    client = null;
    setListening(false);
    target.end().catch(() => undefined);
    scheduleRetry();
  }

  async function connect() {
    if (client || subscribers.size === 0) return;
    const next = new Client({
      connectionString: toListenConnectionString(getConnectionString()),
      keepAlive: true,
    });
    client = next;
    next.on("notification", (message) => dispatch(message.payload));
    next.on("error", () => drop(next));
    next.on("end", () => drop(next));
    try {
      await next.connect();
      await next.query(`LISTEN ${PG_CHANNEL}`);
      if (client !== next) return;
      failureReported = false;
      setListening(true);
    } catch (error) {
      if (subscribers.size > 0) reportFailure(error);
      drop(next);
    }
  }

  return {
    subscribe({ locationId, topics, onChange, onListening }) {
      const subscriber = { locationId, topics: new Set(topics), onChange, onListening };
      subscribers.add(subscriber);
      if (listening) onListening(true);
      void connect();
      return () => {
        subscribers.delete(subscriber);
        if (subscribers.size > 0) return;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = null;
        const idle = client;
        client = null;
        listening = false;
        idle?.end().catch(() => undefined);
      };
    },
  };
}

const globalForLive = globalThis as unknown as { __dolphinLive?: LiveListener };

/** LISTEN needs a direct connection: a transaction pooler would silently drop the messages. */
export const liveListener: LiveListener = (globalForLive.__dolphinLive ??= createLiveListener(
  () => process.env.DIRECT_URL ?? process.env.DATABASE_URL,
));
