/** Facts of one record as a sentence: "Llega el 24 de diciembre, folio OC-1". */
export function joinFacts(facts: ReadonlyArray<string | null | undefined | false>): string {
  const text = facts.filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
