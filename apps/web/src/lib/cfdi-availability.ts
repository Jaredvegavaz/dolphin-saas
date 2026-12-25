/**
 * CFDI 4.0 is announced as "Próximamente". The only PAC adapter is a simulator that
 * returns invented fiscal UUIDs, so no invoice may be issued or cancelled with it.
 *
 * This is code rather than an environment variable on purpose: turn it on only in the
 * change that replaces `createSandboxPacAdapter` with a real PAC in every CFDI action.
 */
export function isCfdiAvailable(): boolean {
  return false;
}

export const CFDI_UNAVAILABLE_ERROR =
  "La facturación CFDI 4.0 estará disponible próximamente.";
