const ZONE_NAMES: Record<string, string> = {
  "America/Mexico_City": "Ciudad de México",
  "America/Tijuana": "Tijuana",
  "America/Cancun": "Cancún",
  "America/Monterrey": "Monterrey",
  "America/Hermosillo": "Hermosillo",
  "America/Mazatlan": "Mazatlán",
  "America/Chihuahua": "Chihuahua",
  "America/Ciudad_Juarez": "Ciudad Juárez",
  "America/Matamoros": "Matamoros",
  "America/Merida": "Mérida",
};

/** "Pesos mexicanos, hora de Ciudad de México" instead of "MXN · America/Mexico_City". */
export function describeCurrencyAndZone(currencyCode: string, timeZone: string): string {
  const currency = currencyCode === "MXN" ? "Pesos mexicanos" : currencyCode;
  const zone =
    ZONE_NAMES[timeZone] ?? timeZone.split("/").at(-1)?.replaceAll("_", " ") ?? timeZone;
  return `${currency}, hora de ${zone}`;
}
