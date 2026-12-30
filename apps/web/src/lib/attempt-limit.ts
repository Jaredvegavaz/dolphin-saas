/**
 * Caps on repeated attempts, kept in memory. That is enough for one server process;
 * running several copies of the app would need a shared store.
 */
export interface AttemptLimit {
  /** Prefix that keeps the counters of each feature apart. */
  scope: string;
  max: number;
  windowMs: number;
}

export type AttemptResult =
  | { ok: true; refund: () => void }
  | { ok: false; error: string };

const MINUTE_MS = 60_000;
const MAX_KEYS = 10_000;

export const PIN_LIMIT = { scope: "pin", max: 10, windowMs: 5 * MINUTE_MS } as const;
export const LOGIN_LIMIT = { scope: "login", max: 10, windowMs: 15 * MINUTE_MS } as const;
/** Wider than LOGIN_LIMIT because everybody in a restaurant shares one address. */
export const LOGIN_ADDRESS_LIMIT = { scope: "login-ip", max: 60, windowMs: 15 * MINUTE_MS } as const;
export const REGISTER_LIMIT = { scope: "register", max: 10, windowMs: 60 * MINUTE_MS } as const;
export const APPLICATION_LIMIT = { scope: "application", max: 5, windowMs: 60 * MINUTE_MS } as const;
export const ONLINE_ORDER_LIMIT = { scope: "online-order", max: 10, windowMs: 10 * MINUTE_MS } as const;
export const COUPON_LIMIT = { scope: "coupon", max: 30, windowMs: 10 * MINUTE_MS } as const;
export const DELIVERY_ZONE_LIMIT = { scope: "zone", max: 60, windowMs: 10 * MINUTE_MS } as const;
/** Per table, not per address: all the guests use the same Wi-Fi. */
export const QR_ORDER_LIMIT = { scope: "qr-order", max: 20, windowMs: 5 * MINUTE_MS } as const;
export const TEST_ALERT_LIMIT = { scope: "test-alert", max: 6, windowMs: 5 * MINUTE_MS } as const;
export const CALL_WAITER_LIMIT = { scope: "call-waiter", max: 5, windowMs: 5 * MINUTE_MS } as const;

interface Counter {
  attempts: number[];
  windowMs: number;
}

const counters = new Map<string, Counter>();

function makeRoom(nowMs: number): void {
  if (counters.size < MAX_KEYS) return;
  for (const [key, counter] of counters) {
    const latest = counter.attempts.at(-1) ?? 0;
    if (latest <= nowMs - counter.windowMs) counters.delete(key);
  }
  const oldestKey = counters.keys().next().value;
  if (counters.size >= MAX_KEYS && oldestKey !== undefined) counters.delete(oldestKey);
}

function describeWait(waitMs: number): string {
  const seconds = Math.max(1, Math.ceil(waitMs / 1000));
  if (seconds < 60) return seconds === 1 ? "1 segundo" : `${seconds} segundos`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minuto" : `${minutes} minutos`;
}

/**
 * Counts the attempt before the caller checks anything, so many requests sent at once
 * cannot get past the cap. Call `refund` when the attempt turns out to be legitimate.
 */
export function takeAttempt(
  limit: AttemptLimit,
  key: string,
  nowMs: number = Date.now(),
): AttemptResult {
  const fullKey = `${limit.scope}:${key}`;
  const counter = counters.get(fullKey) ?? { attempts: [], windowMs: limit.windowMs };
  counter.attempts = counter.attempts.filter((at) => at > nowMs - limit.windowMs);

  if (counter.attempts.length >= limit.max) {
    const waitMs = (counter.attempts[0] ?? nowMs) + limit.windowMs - nowMs;
    return {
      ok: false,
      error: `Demasiados intentos. Espera ${describeWait(waitMs)} y vuelve a probar.`,
    };
  }

  if (!counters.has(fullKey)) makeRoom(nowMs);
  counter.attempts.push(nowMs);
  counters.set(fullKey, counter);

  let refunded = false;
  return {
    ok: true,
    refund: () => {
      if (refunded) return;
      refunded = true;
      const index = counter.attempts.indexOf(nowMs);
      if (index >= 0) counter.attempts.splice(index, 1);
      if (counter.attempts.length === 0 && counters.get(fullKey) === counter) {
        counters.delete(fullKey);
      }
    },
  };
}

export function resetAttemptLimits(): void {
  counters.clear();
}
