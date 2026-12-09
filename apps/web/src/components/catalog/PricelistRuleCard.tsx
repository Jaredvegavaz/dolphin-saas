"use client";

import type { PricelistComputeType, PricelistScope } from "@dolphin/db";
import { Trash2 } from "lucide-react";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { PRICELIST_SCOPE_LABELS } from "./catalog-utils";

export interface PricelistRuleDraft {
  key: string;
  id?: string;
  scope: PricelistScope;
  targetId: string;
  minQty: string;
  startsAt: string;
  endsAt: string;
  computeType: PricelistComputeType;
  fixedPricePesos: string;
  discountPercent: string;
  isActive: boolean;
}

const SCOPE_OPTIONS: readonly PricelistScope[] = ["ALL", "CATEGORY", "ITEM", "VARIANT"];

export function PricelistRuleCard({
  rule,
  targets,
  defaultTargetForScope,
  canDelete,
  disabled,
  onUpdate,
  onRemove,
}: {
  rule: PricelistRuleDraft;
  targets: Array<{ id: string; label: string }>;
  defaultTargetForScope: (scope: PricelistScope) => string;
  canDelete: boolean;
  disabled: boolean;
  onUpdate: (patch: Partial<PricelistRuleDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <GlassPanel plane={1} radius="control" className="flex flex-col gap-3 p-3">
      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <FormField label="Alcance">
            <Select
              value={rule.scope}
              onValueChange={(val) => {
                const nextScope = val as PricelistScope;
                onUpdate({
                  scope: nextScope,
                  targetId: defaultTargetForScope(nextScope),
                });
              }}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPE_OPTIONS.map((sc) => (
                  <SelectItem key={sc} value={sc}>
                    {PRICELIST_SCOPE_LABELS[sc]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>

        {rule.scope !== "ALL" ? (
          <div className="sm:col-span-5">
            <FormField label="Objetivo" required>
              <Select
                value={rule.targetId}
                onValueChange={(val) => onUpdate({ targetId: val })}
                disabled={disabled || targets.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona..." />
                </SelectTrigger>
                <SelectContent>
                  {targets.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>
        ) : null}

        <div className={rule.scope === "ALL" ? "sm:col-span-4" : "sm:col-span-3"}>
          <FormField label="Cant. mínima">
            <Input
              tabularNums
              type="number"
              min={1}
              step="1"
              value={rule.minQty}
              onChange={(e) => onUpdate({ minQty: e.target.value })}
              disabled={disabled}
            />
          </FormField>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <FormField label={esMxMessages.catalog.pricelists.ruleType}>
            <Select
              value={rule.computeType}
              onValueChange={(val) => onUpdate({ computeType: val as PricelistComputeType })}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PERCENT_DISCOUNT">
                  {esMxMessages.catalog.pricelists.percentDiscount}
                </SelectItem>
                <SelectItem value="FIXED">
                  {esMxMessages.catalog.pricelists.fixedPrice}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <div className="sm:col-span-3">
          {rule.computeType === "FIXED" ? (
            <FormField label="Precio fijo (MXN)">
              <Input
                tabularNums
                inputMode="decimal"
                value={rule.fixedPricePesos}
                onChange={(e) => onUpdate({ fixedPricePesos: e.target.value })}
                disabled={disabled}
              />
            </FormField>
          ) : (
            <FormField label="Descuento (%)">
              <Input
                tabularNums
                inputMode="decimal"
                value={rule.discountPercent}
                onChange={(e) => onUpdate({ discountPercent: e.target.value })}
                disabled={disabled}
              />
            </FormField>
          )}
        </div>

        <div className="flex items-end justify-end sm:col-span-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            shape="control"
            disabled={disabled || !canDelete}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
            <span>Quitar</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.pricelists.validFrom}>
          <Input
            type="datetime-local"
            value={rule.startsAt}
            onChange={(e) => onUpdate({ startsAt: e.target.value })}
            disabled={disabled}
          />
        </FormField>
        <FormField label={esMxMessages.catalog.pricelists.validUntil}>
          <Input
            type="datetime-local"
            value={rule.endsAt}
            onChange={(e) => onUpdate({ endsAt: e.target.value })}
            disabled={disabled}
          />
        </FormField>
      </div>
    </GlassPanel>
  );
}
