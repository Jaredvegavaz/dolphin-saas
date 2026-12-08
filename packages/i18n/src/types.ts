import type { esMxMessages } from "./locales/es-MX";

type DeepStringRecord<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Record<string, unknown>
      ? DeepStringRecord<T[K]>
      : never;
};

type JoinKey<K, P> = K extends string
  ? P extends string
    ? `${K}.${P}`
    : never
  : never;

type NestedMessageKeys<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends object
      ? JoinKey<K, NestedMessageKeys<T[K]>>
      : never;
}[keyof T & string];

/**
 * Structural message catalog type derived from `esMxMessages`.
 * Every secondary locale must match the exact key tree with string leaves.
 */
export type Messages = DeepStringRecord<typeof esMxMessages>;

/**
 * Recursive dot-delimited union of all valid translation keys.
 */
export type MessageKey = NestedMessageKeys<Messages>;

/**
 * Named interpolation parameters passed to `t(key, params)`.
 */
export type TranslateParams = Record<string, string | number>;
