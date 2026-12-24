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
}

export interface LiveListener {
  subscribe: (subscriber: {
    locationId: string;
    topics: readonly LiveTopic[];
    onChange: (topic: LiveTopic) => void;
  }) => () => void;
}

/**
 * One database connection per server process, shared by every open screen. It opens with the
 * first screen, closes with the last one, and costs nothing while nobody changes anything.
 */
export function createLiveListener(getConnectionString: () => string | undefined): LiveListener {
  const subscribers = new Set<Subscriber>();
  let client: Client | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function dispatch(payload: string | undefined) {
    const [topic, locationId] = (payload ?? "").split(":");
    for (const subscriber of [...subscribers]) {
      if (subscriber.locationId === locationId && subscriber.topics.has(topic as LiveTopic)) {
        subscriber.onChange(topic as LiveTopic);
      }
    }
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
    target.end().catch(() => undefined);
    scheduleRetry();
  }

  async function connect() {
    if (client || subscribers.size === 0) return;
    const next = new Client({ connectionString: getConnectionString(), keepAlive: true });
    client = next;
    next.on("notification", (message) => dispatch(message.payload));
    next.on("error", () => drop(next));
    next.on("end", () => drop(next));
    try {
      await next.connect();
      await next.query(`LISTEN ${PG_CHANNEL}`);
      // Whatever happened before listening was missed, so every screen refreshes once.
      for (const { topics, onChange } of [...subscribers]) topics.forEach((t) => onChange(t));
    } catch {
      drop(next);
    }
  }

  return {
    subscribe({ locationId, topics, onChange }) {
      const subscriber: Subscriber = { locationId, topics: new Set(topics), onChange };
      subscribers.add(subscriber);
      void connect();
      return () => {
        subscribers.delete(subscriber);
        if (subscribers.size > 0) return;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = null;
        const idle = client;
        client = null;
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
