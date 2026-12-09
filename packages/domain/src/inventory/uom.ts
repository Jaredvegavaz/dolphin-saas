import Decimal from "decimal.js";
import { Cents, assertNonNegativeCents, normalizeZero } from "../money/index";

/**
 * Number of sub-cents per cent (`0.0001` cent precision) used across unit
 * price conversions and AVCO valuation so small stock units (`g`/`ml`) never
 * truncate to zero.
 */
export const SUB_CENTS_PER_CENT = 10_000;

export type UomErrorCode =
  | "INVALID_QUANTITY"
  | "INVALID_FACTOR"
  | "INCOMPATIBLE_DIMENSIONS"
  | "DUPLICATE_ALIAS"
  | "UOM_CYCLE"
  | "UNKNOWN_PARENT_UOM";

export class UomConversionError extends Error {
  public readonly code: UomErrorCode;

  constructor(code: UomErrorCode, message: string) {
    super(message);
    this.name = "UomConversionError";
    this.code = code;
    Object.setPrototypeOf(this, UomConversionError.prototype);
  }
}

export interface UomDefinition {
  id: string;
  code?: string;
  name?: string;
  categoryId: string;
  /** Number of category-root units equal to 1 unit of this UoM (> 0). */
  absoluteFactor: Decimal.Value;
  /** Set `false` for generic non-convertible pack buckets (e.g. "custom"). */
  isConvertible?: boolean;
}

export interface UomTreeNodeInput {
  id: string;
  code?: string;
  name?: string;
  categoryId: string;
  parentId?: string | null;
  /** How many `parentId` units equal 1 unit of this UoM (root uses 1). */
  factorToParent: Decimal.Value;
  isConvertible?: boolean;
}

export interface ItemUomAlias {
  id?: string;
  uom: UomDefinition;
  /** How many `stockUom` units equal 1 unit of `alias.uom` (> 0). */
  customToStock: Decimal.Value;
}

export interface ItemUomContext {
  stockUom: UomDefinition;
  aliases?: readonly ItemUomAlias[];
}

export interface ConvertQuantityInput {
  qty: Decimal.Value;
  fromUom: UomDefinition;
  toUom: UomDefinition;
  item?: ItemUomContext;
}

export interface ConvertUnitPriceInput {
  priceCents: Cents;
  priceSubCents?: number;
  fromUom: UomDefinition;
  toUom: UomDefinition;
  item?: ItemUomContext;
}

export interface ConvertedUnitPrice {
  /** Rounded integer cents (`ROUND_HALF_UP`) per `toUom`. */
  unitPriceCents: Cents;
  /** Integer floor cents component of the exact sub-cent price. */
  flooredCents: Cents;
  /** Integer remainder in `[0, 9_999]` (`flooredCents * 10_000 + subCents`). */
  subCents: number;
  /** Exact unrounded Decimal value in cents per `toUom`. */
  exactCents: Decimal;
}

export interface UomConversionRatio {
  num: Decimal;
  den: Decimal;
}

function parsePositiveFactor(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new UomConversionError("INVALID_FACTOR", `Factor inválido para ${label}`);
  }
  if (!d.isFinite() || d.lte(0)) {
    throw new UomConversionError(
      "INVALID_FACTOR",
      `El factor para ${label} debe ser finito y mayor a 0`
    );
  }
  return d;
}

function parseFiniteDecimal(value: Decimal.Value, label: string): Decimal {
  let d: Decimal;
  try {
    d = new Decimal(value);
  } catch {
    throw new UomConversionError("INVALID_QUANTITY", `Cantidad inválida para ${label}`);
  }
  if (!d.isFinite()) {
    throw new UomConversionError("INVALID_QUANTITY", `La cantidad para ${label} debe ser finita`);
  }
  return d.isZero() ? new Decimal(0) : d;
}

function isCategoryConvertible(uom: UomDefinition): boolean {
  return uom.isConvertible !== false;
}

function buildAliasMap(aliases: readonly ItemUomAlias[] | undefined): Map<string, ItemUomAlias> {
  const map = new Map<string, ItemUomAlias>();
  if (!aliases) return map;

  for (const alias of aliases) {
    if (map.has(alias.uom.id)) {
      throw new UomConversionError(
        "DUPLICATE_ALIAS",
        `Alias UoM duplicado para "${alias.uom.id}"`
      );
    }
    parsePositiveFactor(alias.customToStock, `ItemUomAlias(${alias.uom.id}).customToStock`);
    parsePositiveFactor(alias.uom.absoluteFactor, `Uom(${alias.uom.id}).absoluteFactor`);
    map.set(alias.uom.id, alias);
  }
  return map;
}

function resolveFactorToStock(
  uom: UomDefinition,
  stockUom: UomDefinition,
  aliases: readonly ItemUomAlias[],
  aliasMap: ReadonlyMap<string, ItemUomAlias>
): UomConversionRatio {
  const uomFactor = parsePositiveFactor(uom.absoluteFactor, `Uom(${uom.id}).absoluteFactor`);
  const stockFactor = parsePositiveFactor(
    stockUom.absoluteFactor,
    `stockUom(${stockUom.id}).absoluteFactor`
  );

  if (uom.id === stockUom.id) {
    return { num: new Decimal(1), den: new Decimal(1) };
  }

  const directAlias = aliasMap.get(uom.id);
  if (directAlias) {
    return {
      num: parsePositiveFactor(
        directAlias.customToStock,
        `ItemUomAlias(${uom.id}).customToStock`
      ),
      den: new Decimal(1),
    };
  }

  if (
    uom.categoryId === stockUom.categoryId &&
    isCategoryConvertible(uom) &&
    isCategoryConvertible(stockUom)
  ) {
    return { num: uomFactor, den: stockFactor };
  }

  if (isCategoryConvertible(uom)) {
    const categoryMatches = aliases.filter(
      (a) => a.uom.categoryId === uom.categoryId && isCategoryConvertible(a.uom)
    );
    if (categoryMatches.length === 1) {
      const bridge = categoryMatches[0]!;
      const bridgeFactor = parsePositiveFactor(
        bridge.uom.absoluteFactor,
        `Uom(${bridge.uom.id}).absoluteFactor`
      );
      const customToStock = parsePositiveFactor(
        bridge.customToStock,
        `ItemUomAlias(${bridge.uom.id}).customToStock`
      );
      return {
        num: uomFactor.mul(customToStock),
        den: bridgeFactor,
      };
    }
  }

  throw new UomConversionError(
    "INCOMPATIBLE_DIMENSIONS",
    `No es posible convertir UoM "${uom.id}" (${uom.categoryId}) hacia "${stockUom.id}" (${stockUom.categoryId}) sin un ItemUomAlias`
  );
}

/**
 * Returns exact rational conversion ratio `(num, den)` such that
 * `1 fromUom = (num / den) toUom`, avoiding intermediate division rounding.
 */
export function getUomConversionRatio(
  fromUom: UomDefinition,
  toUom: UomDefinition,
  item?: ItemUomContext
): UomConversionRatio {
  const fromFactor = parsePositiveFactor(
    fromUom.absoluteFactor,
    `fromUom(${fromUom.id}).absoluteFactor`
  );
  const toFactor = parsePositiveFactor(
    toUom.absoluteFactor,
    `toUom(${toUom.id}).absoluteFactor`
  );

  if (fromUom.id === toUom.id) {
    return { num: new Decimal(1), den: new Decimal(1) };
  }

  if (!item) {
    if (
      fromUom.categoryId === toUom.categoryId &&
      isCategoryConvertible(fromUom) &&
      isCategoryConvertible(toUom)
    ) {
      return { num: fromFactor, den: toFactor };
    }
    throw new UomConversionError(
      "INCOMPATIBLE_DIMENSIONS",
      `Dimensiones incompatibles entre "${fromUom.id}" (${fromUom.categoryId}) y "${toUom.id}" (${toUom.categoryId})`
    );
  }

  const aliases = item.aliases ?? [];
  const aliasMap = buildAliasMap(aliases);
  const hasExplicitFrom = fromUom.id === item.stockUom.id || aliasMap.has(fromUom.id);
  const hasExplicitTo = toUom.id === item.stockUom.id || aliasMap.has(toUom.id);

  if (
    fromUom.categoryId === toUom.categoryId &&
    isCategoryConvertible(fromUom) &&
    isCategoryConvertible(toUom) &&
    !(hasExplicitFrom && hasExplicitTo)
  ) {
    return { num: fromFactor, den: toFactor };
  }

  const fromToStock = resolveFactorToStock(fromUom, item.stockUom, aliases, aliasMap);
  const toToStock = resolveFactorToStock(toUom, item.stockUom, aliases, aliasMap);

  return {
    num: fromToStock.num.mul(toToStock.den),
    den: fromToStock.den.mul(toToStock.num),
  };
}

/**
 * Resolves a parent-child tree of UoM definitions into flat `UomDefinition`
 * entries with `absoluteFactor` relative to each category root.
 */
export function resolveUomTreeFactors(
  nodes: readonly UomTreeNodeInput[]
): UomDefinition[] {
  const byId = new Map<string, UomTreeNodeInput>();
  for (const node of nodes) {
    byId.set(node.id, node);
  }

  const resolved = new Map<string, Decimal>();

  const computeFactor = (id: string, stack: Set<string>): Decimal => {
    const cached = resolved.get(id);
    if (cached) return cached;

    if (stack.has(id)) {
      throw new UomConversionError(
        "UOM_CYCLE",
        `Ciclo detectado en jerarquía de UoM en "${id}"`
      );
    }

    const node = byId.get(id);
    if (!node) {
      throw new UomConversionError(
        "UNKNOWN_PARENT_UOM",
        `UoM padre no encontrado: "${id}"`
      );
    }

    const localFactor = parsePositiveFactor(node.factorToParent, `Uom(${node.id}).factorToParent`);
    if (!node.parentId) {
      resolved.set(id, localFactor);
      return localFactor;
    }

    const parentNode = byId.get(node.parentId);
    if (!parentNode) {
      throw new UomConversionError(
        "UNKNOWN_PARENT_UOM",
        `UoM padre "${node.parentId}" no existe para "${node.id}"`
      );
    }
    if (parentNode.categoryId !== node.categoryId) {
      throw new UomConversionError(
        "INCOMPATIBLE_DIMENSIONS",
        `UoM "${node.id}" (${node.categoryId}) no puede tener padre en otra categoría (${parentNode.categoryId})`
      );
    }

    stack.add(id);
    const parentAbs = computeFactor(node.parentId, stack);
    stack.delete(id);

    const abs = parentAbs.mul(localFactor);
    resolved.set(id, abs);
    return abs;
  };

  return nodes.map((node) => ({
    id: node.id,
    code: node.code,
    name: node.name,
    categoryId: node.categoryId,
    absoluteFactor: computeFactor(node.id, new Set<string>()),
    isConvertible: node.isConvertible,
  }));
}

/**
 * Converts `qty` from `fromUom` to `toUom` using same-dimension `absoluteFactor`
 * ratios and optional cross-dimension `ItemUomAlias.customToStock` bridges.
 */
export function convertQuantity(input: ConvertQuantityInput): Decimal {
  const qty = parseFiniteDecimal(input.qty, "qty");
  const { num, den } = getUomConversionRatio(input.fromUom, input.toUom, input.item);
  if (qty.isZero()) {
    return new Decimal(0);
  }
  const converted = qty.mul(num).div(den);
  return converted.isZero() ? new Decimal(0) : converted;
}

/**
 * Converts a unit price from `fromUom` to `toUom` (inverse of quantity conversion)
 * preserving `10_000` sub-cent precision alongside rounded integer cents.
 */
export function convertUnitPrice(input: ConvertUnitPriceInput): ConvertedUnitPrice {
  const priceCents = assertNonNegativeCents(input.priceCents, "priceCents");
  const subCentsInput = input.priceSubCents ?? 0;
  if (
    !Number.isSafeInteger(subCentsInput) ||
    subCentsInput < 0 ||
    subCentsInput >= SUB_CENTS_PER_CENT
  ) {
    throw new UomConversionError(
      "INVALID_FACTOR",
      `priceSubCents debe ser entero en [0, ${SUB_CENTS_PER_CENT - 1}], recibido ${subCentsInput}`
    );
  }

  const { num, den } = getUomConversionRatio(input.fromUom, input.toUom, input.item);
  const exactFromCents = new Decimal(priceCents).plus(
    new Decimal(subCentsInput).div(SUB_CENTS_PER_CENT)
  );
  const exactCents = exactFromCents.mul(den).div(num);
  const totalSubCents = exactCents
    .mul(SUB_CENTS_PER_CENT)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  return {
    unitPriceCents: normalizeZero(
      exactCents.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
    ),
    flooredCents: normalizeZero(totalSubCents.divToInt(SUB_CENTS_PER_CENT).toNumber()),
    subCents: normalizeZero(totalSubCents.mod(SUB_CENTS_PER_CENT).toNumber()),
    exactCents: exactCents.isZero() ? new Decimal(0) : exactCents,
  };
}
