/**
 * Facts shared by the legal pages. Change the date whenever the meaning of a text changes, and the
 * list of providers whenever Dolphin moves to another one: restaurants must be able to see it.
 */
export const LEGAL_UPDATED = { label: "30 de diciembre de 2026", iso: "2026-12-30" };

export interface ServiceProvider {
  name: string;
  purpose: string;
}

export const SERVICE_PROVIDERS: readonly ServiceProvider[] = [
  { name: "Vercel", purpose: "publica la página y ejecuta el sistema" },
  { name: "Supabase", purpose: "guarda la base de datos" },
];

/** Days a restaurant has to ask for its copy, and the limit to erase its data afterwards. */
export const COPY_DAYS = 30;
export const ERASE_DAYS = 60;

/** Notice before a change of price or of these texts. */
export const CHANGE_NOTICE_DAYS = 30;
