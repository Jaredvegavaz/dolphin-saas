import { hasMedicalAllergy } from "@dolphin/domain";

const SEPARATOR = " · ";
const PREFIX = "Alergia: ";
const MAX_NOTE_LENGTH = 300;

function splitNote(note: string | null | undefined): string[] {
  return (note ?? "")
    .split(SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The allergy written in an order note, without its "Alergia:" label. */
export function readDeclaredAllergy(note: string | null | undefined): string {
  return splitNote(note)
    .filter((part) => hasMedicalAllergy(part))
    .map((part) => (part.startsWith(PREFIX) ? part.slice(PREFIX.length) : part))
    .join(", ");
}

/** Sets, replaces or (with an empty text) removes the allergy; other notes stay. */
export function writeDeclaredAllergy(
  note: string | null | undefined,
  allergy: string,
): string | null {
  const others = splitNote(note).filter((part) => !hasMedicalAllergy(part));
  const text = allergy.replaceAll(SEPARATOR, ", ").trim();
  const parts = text ? [`${PREFIX}${text}`, ...others] : others;
  return parts.join(SEPARATOR).slice(0, MAX_NOTE_LENGTH) || null;
}

/** Applies a new general note without losing an allergy declared earlier. */
export function keepDeclaredAllergy(
  current: string | null | undefined,
  incoming: string | null | undefined,
): string | null {
  const incomingParts = splitNote(incoming);
  const kept = splitNote(current).filter(
    (part) => hasMedicalAllergy(part) && !incomingParts.includes(part),
  );
  return [...kept, ...incomingParts].join(SEPARATOR) || null;
}

/** Allergy lines for the printed kitchen ticket, from the order and its dishes. */
export function kitchenAllergyAlerts(
  order: { hasAllergy: boolean; kitchenNote: string | null },
  lineNotes: ReadonlyArray<string | null | undefined> = [],
): string[] {
  if (!order.hasAllergy) return [];
  const declared = [order.kitchenNote, ...lineNotes]
    .map((note) => readDeclaredAllergy(note))
    .filter(Boolean);
  return declared.length > 0 ? [...new Set(declared)] : ["Confirmar con quien tomó el pedido"];
}
