import { z } from "zod";

/** The server calls this address, so only the services of the phone makers are accepted. */
const PUSH_HOSTS = ["fcm.googleapis.com", "jmt17.google.com"];
const PUSH_HOST_SUFFIXES = [
  ".push.apple.com",
  ".push.services.mozilla.com",
  ".notify.windows.com",
];

export function isPushServiceUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  return (
    PUSH_HOSTS.includes(url.hostname) ||
    PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
  );
}

const endpointSchema = z
  .string()
  .max(1024)
  .refine(isPushServiceUrl, "Este navegador no puede recibir avisos");

const base64Url = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, "Datos inválidos")
    .refine((value) => Buffer.from(value, "base64url").length === bytes, "Datos inválidos");

export const readyAlertDeviceSchema = z.object({
  endpoint: endpointSchema,
  p256dh: base64Url(65),
  auth: base64Url(16),
});

export const readyAlertEndpointSchema = z.object({ endpoint: endpointSchema });

export const readyAlertAudienceSchema = z.object({
  audience: z.enum(["TABLE_WAITER", "ALL_WAITERS", "OFF"]),
});

export type ReadyAlertDeviceInput = z.infer<typeof readyAlertDeviceSchema>;
export type ReadyAlertEndpointInput = z.infer<typeof readyAlertEndpointSchema>;
export type ReadyAlertAudienceInput = z.infer<typeof readyAlertAudienceSchema>;
