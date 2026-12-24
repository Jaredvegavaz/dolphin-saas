import type { KdsAllergyGateResult, KdsModifierMetadata, KdsRuleOrderInput } from "./types";

const MEDICAL_ALLERGY_REGEX =
  /(^|[^a-z0-9])(alergia|alergias|alergico|alergica|alergicos|alergicas|alergeno|alergenos|intolerancia|intolerancias|intolerante|intolerantes|celiaco|celiaca|celiacos|celiacas|anafilaxia|allergy|allergic|celiac|anaphylaxis)([^a-z0-9]|$)/i;

const NON_FOOD_OPERATIONAL_PATTERNS: readonly RegExp[] = [
  /\bsin\s+costo\b/gi,
  /\bsin\s+cargo\b/gi,
  /\bsin\s+propina\b/gi,
  /\bsin\s+factura\b/gi,
  /\bsin\s+cambio\b/gi,
  /\bsin\s+cubiertos?\b/gi,
  /\bsin\s+popotes?\b/gi,
  /\bsin\s+servilletas?\b/gi,
  /\bsin\s+bolsas?\b/gi,
  /(^|[^a-z0-9])no\.(?=[^a-z0-9]|$)/gi,
  /\bmesa\s+no\b/gi,
  /\bno\s+tardar?\b/gi,
  /\bno\s+muy\b/gi,
  /\bno\s+tan\b/gi,
  /\bno\s+aplica\b/gi,
];

export function normalizeKdsText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripNonFoodPhrases(normalizedText: string): string {
  if (!normalizedText) return "";
  let cleaned = normalizedText;
  for (const pattern of NON_FOOD_OPERATIONAL_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  return cleaned.replace(/\s+/g, " ").trim();
}

/**
 * Returns `true` exclusively for real clinical allergies/intolerances.
 * Ordinary customizations ("sin verdura", "sin cebolla") return `false`.
 */
export function hasMedicalAllergy(rawText: string | null | undefined): boolean {
  const normalized = normalizeKdsText(rawText);
  if (!normalized) return false;
  const cleaned = stripNonFoodPhrases(normalized);
  if (!cleaned) return false;
  return MEDICAL_ALLERGY_REGEX.test(cleaned);
}

export function hasAllergyOrRestriction(rawText: string | null | undefined): boolean {
  return hasMedicalAllergy(rawText);
}

interface ParsedModifierEntry {
  name?: unknown;
}

export function parseModifierNames(selectedModifiers: KdsModifierMetadata): string[] {
  if (!selectedModifiers) return [];
  if (Array.isArray(selectedModifiers)) {
    return selectedModifiers
      .map((m) => (typeof m.name === "string" ? m.name.trim() : ""))
      .filter((name) => name.length > 0);
  }
  if (typeof selectedModifiers !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(selectedModifiers);
    if (!Array.isArray(parsed)) return [];
    const names: string[] = [];
    for (const entry of parsed) {
      if (entry && typeof entry === "object") {
        const modName = (entry as ParsedModifierEntry).name;
        if (typeof modName === "string" && modName.trim().length > 0) {
          names.push(modName.trim());
        }
      }
    }
    return names;
  } catch {
    return [];
  }
}

export function extractAllergyAlerts(order: {
  notes?: string | null;
  items: ReadonlyArray<{
    name: string;
    notes?: string | null;
    selectedModifiers?: KdsModifierMetadata;
  }>;
}): string[] {
  const alerts: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (label: string) => {
    const key = normalizeKdsText(label);
    if (!key || seen.has(key)) return;
    seen.add(key);
    alerts.push(label);
  };

  if (order.notes && hasMedicalAllergy(order.notes)) {
    pushUnique(order.notes.trim().toUpperCase());
  }

  for (const item of order.items) {
    const itemNameUpper = (item.name || "PLATILLO").trim().toUpperCase();

    if (item.notes && hasMedicalAllergy(item.notes)) {
      pushUnique(`${itemNameUpper}: ${item.notes.trim().toUpperCase()}`);
    }

    for (const modName of parseModifierNames(item.selectedModifiers)) {
      if (hasMedicalAllergy(modName)) {
        pushUnique(`${itemNameUpper}: ${modName.toUpperCase()}`);
      }
    }
  }

  return alerts;
}

export function extractItemCustomizations(item: {
  notes?: string | null;
  selectedModifiers?: KdsModifierMetadata;
}): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const add = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const key = normalizeKdsText(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  for (const modName of parseModifierNames(item.selectedModifiers)) {
    if (!hasMedicalAllergy(modName)) {
      add(modName);
    }
  }

  if (item.notes && !hasMedicalAllergy(item.notes)) {
    add(item.notes);
  }

  return result;
}

/**
 * Clinical allergy acknowledgment gate: prevents bumping an order with
 * medical allergy alerts unless `allergyAckAt` has been explicitly confirmed.
 */
export function evaluateAllergyAckGate(
  order: Pick<KdsRuleOrderInput, "notes" | "items" | "allergyAckAt">
): KdsAllergyGateResult {
  const alerts = extractAllergyAlerts(order);
  const hasAllergies = alerts.length > 0;
  const isAcknowledged = Boolean(order.allergyAckAt);

  if (hasAllergies && !isAcknowledged) {
    return {
      allowed: false,
      hasAllergies: true,
      isAcknowledged: false,
      alerts,
      reason: "Debes confirmar la alerta clínica de alergia antes de marcar el pedido listo.",
    };
  }

  return {
    allowed: true,
    hasAllergies,
    isAcknowledged,
    alerts,
  };
}
