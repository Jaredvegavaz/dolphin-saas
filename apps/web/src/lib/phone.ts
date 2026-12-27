/** "+525512345601" as people write it: "55 1234 5601". Foreign numbers stay as they are. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const national = /^(?:\+?52)?1?(\d{10})$/.exec(phone.replace(/[\s()-]/g, ""))?.[1];
  if (!national) return phone;
  // Mexico City, Guadalajara and Monterrey have two-digit area codes.
  const area = /^(55|56|33|81)/.test(national) ? 2 : 3;
  const rest = national.slice(area);
  return `${national.slice(0, area)} ${rest.slice(0, -4)} ${rest.slice(-4)}`;
}
