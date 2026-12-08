import Decimal from "decimal.js";
import { z } from "zod";
import {
  Cents,
  addCents,
  assertCents,
  assertNonNegativeCents,
  multiplyCentsByQty,
} from "../money/index";

export const ModifierSelectionTypeSchema = z.enum(["SINGLE", "PILLS", "MULTI", "COLOR"]);
export type ModifierSelectionType = z.infer<typeof ModifierSelectionTypeSchema>;

export interface ModifierOptionRule {
  id: string;
  name: string;
  priceExtraCents: Cents;
  isAvailable: boolean;
  isCustomText?: boolean;
  excludedOptionIds?: readonly string[];
}

export interface ModifierGroupRule {
  id: string;
  name: string;
  selectionType?: ModifierSelectionType;
  minSelection: number;
  maxSelection: number;
  isRequired: boolean;
  options: readonly ModifierOptionRule[];
}

export interface SelectedModifierInput {
  optionId: string;
  groupId: string;
  name?: string;
  customText?: string | null;
}

export interface ValidatedModifierSelection {
  optionId: string;
  groupId: string;
  name: string;
  priceExtraCents: Cents;
  customText?: string;
}

export interface ModifierValidationResult {
  isValid: boolean;
  errors: string[];
  totalExtraCents: Cents;
  validatedModifiers: ValidatedModifierSelection[];
}

/**
 * Validates modifier selections against min/max rules, availability,
 * non-MULTI cardinality, unknown options, and bidirectional exclusions.
 * Authoritative `priceExtraCents` is resolved strictly from catalog `groups`.
 */
export function validateModifierSelections(
  groups: readonly ModifierGroupRule[],
  selectedModifiers: readonly SelectedModifierInput[]
): ModifierValidationResult {
  const errors: string[] = [];
  const validatedModifiers: ValidatedModifierSelection[] = [];
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const optionLookup = new Map<string, { group: ModifierGroupRule; option: ModifierOptionRule }>();

  for (const group of groups) {
    for (const option of group.options) {
      optionLookup.set(`${group.id}::${option.id}`, { group, option });
    }
  }

  const seenSelectedKeys = new Set<string>();
  const selectedByGroup = new Map<string, SelectedModifierInput[]>();

  for (const sel of selectedModifiers) {
    if (!groupById.has(sel.groupId)) {
      errors.push(`El grupo de modificadores "${sel.groupId}" no es válido para este producto.`);
      continue;
    }
    const key = `${sel.groupId}::${sel.optionId}`;
    if (seenSelectedKeys.has(key)) {
      errors.push(`La opción "${sel.name ?? sel.optionId}" fue seleccionada más de una vez.`);
      continue;
    }
    seenSelectedKeys.add(key);

    const list = selectedByGroup.get(sel.groupId) ?? [];
    list.push(sel);
    selectedByGroup.set(sel.groupId, list);
  }

  for (const group of groups) {
    const selections = selectedByGroup.get(group.id) ?? [];
    const count = selections.length;
    const minRequired = group.isRequired ? Math.max(group.minSelection, 1) : group.minSelection;
    const isMulti = group.selectionType === undefined || group.selectionType === "MULTI";
    const effectiveMax = isMulti ? group.maxSelection : 1;

    if (count < minRequired) {
      errors.push(
        `Grupo "${group.name}": debes seleccionar al menos ${minRequired} opción(es).`
      );
    }

    if (effectiveMax > 0 && count > effectiveMax) {
      errors.push(
        `Grupo "${group.name}": no puedes seleccionar más de ${effectiveMax} opción(es).`
      );
    }

    for (const sel of selections) {
      const found = optionLookup.get(`${group.id}::${sel.optionId}`);
      if (!found) {
        errors.push(`La opción "${sel.name ?? sel.optionId}" no pertenece al grupo "${group.name}".`);
        continue;
      }
      if (!found.option.isAvailable) {
        errors.push(`La opción "${found.option.name}" no está disponible actualmente.`);
        continue;
      }
      const trimmedCustom = sel.customText?.trim();
      validatedModifiers.push({
        optionId: found.option.id,
        groupId: group.id,
        name: found.option.name,
        priceExtraCents: assertCents(found.option.priceExtraCents, "priceExtraCents"),
        ...(found.option.isCustomText && trimmedCustom ? { customText: trimmedCustom } : {}),
      });
    }
  }

  const selectedIds = new Set(validatedModifiers.map((m) => m.optionId));
  const reportedConflictPairs = new Set<string>();

  for (const mod of validatedModifiers) {
    const opt = optionLookup.get(`${mod.groupId}::${mod.optionId}`)?.option;
    if (!opt?.excludedOptionIds) continue;
    for (const excludedId of opt.excludedOptionIds) {
      if (!selectedIds.has(excludedId)) continue;
      const pairKey = [mod.optionId, excludedId].sort().join("::");
      if (reportedConflictPairs.has(pairKey)) continue;
      reportedConflictPairs.add(pairKey);
      const conflictMod = validatedModifiers.find((m) => m.optionId === excludedId);
      errors.push(
        `Las opciones "${mod.name}" y "${conflictMod?.name ?? excludedId}" son incompatibles entre sí.`
      );
    }
  }

  const totalExtraCents = validatedModifiers.reduce((acc, m) => addCents(acc, m.priceExtraCents), 0);

  return {
    isValid: errors.length === 0,
    errors,
    totalExtraCents,
    validatedModifiers,
  };
}

export interface ItemPricingInput {
  basePriceCents: Cents;
  quantity: Decimal.Value;
  modifierExtraCentsList: readonly Cents[];
}

export function calculateItemPricing(input: ItemPricingInput): {
  unitPriceCents: Cents;
  modifiersDeltaCents: Cents;
  totalPriceCents: Cents;
} {
  const base = assertNonNegativeCents(input.basePriceCents, "basePriceCents");
  const qty = new Decimal(input.quantity);
  if (qty.lte(0)) {
    throw new Error("La cantidad debe ser mayor a 0");
  }
  const modifiersDeltaCents = input.modifierExtraCentsList.reduce(
    (sum, d) => addCents(sum, d),
    0
  );
  const unitPriceCents = addCents(base, modifiersDeltaCents);
  if (unitPriceCents < 0) {
    throw new Error("El precio unitario resultante no puede ser negativo");
  }
  const totalPriceCents = multiplyCentsByQty(unitPriceCents, qty);
  return { unitPriceCents, modifiersDeltaCents, totalPriceCents };
}
