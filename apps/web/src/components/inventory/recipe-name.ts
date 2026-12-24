/** Shows recipes saved as "Escandallo X" (old default name) as "Receta de X". */
export function displayRecipeName(name: string): string {
  return name.replace(/^Escandallo\s+(?=\S)/i, "Receta de ");
}
