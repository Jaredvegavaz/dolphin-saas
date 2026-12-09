"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MenuItemType } from "@dolphin/db";
import {
  Button,
  Checkbox,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertMenuItemAction } from "@/actions/catalog-items";
import { esMxMessages } from "@/lib/i18n";
import { ITEM_TYPE_LABELS } from "./catalog-utils";
import { MenuItemComboEditor } from "./MenuItemComboEditor";
import {
  buildMenuItemPayload,
  createInitialMenuItemDraft,
  NO_CATEGORY_SENTINEL,
  type MenuItemFormDraft,
} from "./menu-item-form-helpers";
import { MenuItemVariantsAndModifiers } from "./MenuItemVariantsAndModifiers";
import type {
  CatalogCategoryDto,
  CatalogMenuItemDto,
  CatalogModifierGroupDto,
  CatalogTaxDto,
} from "./types";

const ITEM_TYPE_OPTIONS: readonly MenuItemType[] = ["CONSUMABLE", "SERVICE", "COMBO"];

function MenuItemSheetForm({
  item,
  categories,
  taxes,
  modifierGroups,
  comboChoices,
  onClose,
}: {
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<MenuItemFormDraft>(() =>
    createInitialMenuItemDraft(item, taxes),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function update<K extends keyof MenuItemFormDraft>(key: K, value: MenuItemFormDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function toggleTax(taxId: string) {
    setDraft((prev) => ({
      ...prev,
      taxIds: prev.taxIds.includes(taxId)
        ? prev.taxIds.filter((id) => id !== taxId)
        : [...prev.taxIds, taxId],
    }));
  }

  function toggleModifierGroup(groupId: string) {
    setDraft((prev) => ({
      ...prev,
      modifierGroupIds: prev.modifierGroupIds.includes(groupId)
        ? prev.modifierGroupIds.filter((id) => id !== groupId)
        : [...prev.modifierGroupIds, groupId],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildMenuItemPayload(draft, item?.id);
    if (!built.ok) {
      setErrors(built.errors);
      toast.error(built.message);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await upsertMenuItemAction(built.data);
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        item
          ? `Platillo "${built.data.name}" actualizado`
          : `Platillo "${built.data.name}" agregado al catálogo`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar el platillo");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.items.name} error={errors.name} required>
          <Input
            placeholder={esMxMessages.catalog.items.namePlaceholder}
            value={draft.name}
            onChange={(e) => update("name", e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField label="Tipo de producto" error={errors.itemType} required>
          <Select
            value={draft.itemType}
            onValueChange={(val) => update("itemType", val as MenuItemType)}
            disabled={submitting}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ITEM_TYPE_OPTIONS.map((type) => (
                <SelectItem key={type} value={type}>
                  {ITEM_TYPE_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={`${esMxMessages.catalog.items.basePrice} (MXN)`} error={errors.basePriceCents} required>
          <Input
            tabularNums
            inputMode="decimal"
            placeholder="185.00"
            value={draft.basePricePesos}
            onChange={(e) => update("basePricePesos", e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField label={`${esMxMessages.catalog.items.cost} (MXN)`} error={errors.costCents}>
          <Input
            tabularNums
            inputMode="decimal"
            placeholder="52.00"
            value={draft.costPesos}
            onChange={(e) => update("costPesos", e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField label={esMxMessages.catalog.items.prepTimeMinutes} error={errors.prepTimeMinutes}>
          <Input
            tabularNums
            type="number"
            min={0}
            max={240}
            value={draft.prepTimeMinutes}
            onChange={(e) => update("prepTimeMinutes", e.target.value)}
            disabled={submitting}
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.items.category} error={errors.categoryId}>
          <Select
            value={draft.categoryId}
            onValueChange={(val) => update("categoryId", val)}
            disabled={submitting}
          >
            <SelectTrigger>
              <SelectValue placeholder="Sin categoría" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CATEGORY_SENTINEL}>Sin categoría</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="URL de imagen (https:// o /...)" error={errors.imageUrl}>
          <Input
            placeholder="https://... o /images/platillo.jpg"
            value={draft.imageUrl}
            onChange={(e) => update("imageUrl", e.target.value)}
            disabled={submitting}
          />
        </FormField>
      </div>

      <FormField label={esMxMessages.catalog.items.description} error={errors.description}>
        <Textarea
          rows={2}
          placeholder={esMxMessages.catalog.items.descriptionPlaceholder}
          value={draft.description}
          onChange={(e) => update("description", e.target.value)}
          disabled={submitting}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-4">
        <FormField label={esMxMessages.catalog.items.sku} error={errors.sku}>
          <Input placeholder="CM-TACO" value={draft.sku} onChange={(e) => update("sku", e.target.value)} disabled={submitting} />
        </FormField>
        <FormField label={esMxMessages.catalog.items.barcode} error={errors.barcode}>
          <Input placeholder="750..." value={draft.barcode} onChange={(e) => update("barcode", e.target.value)} disabled={submitting} />
        </FormField>
        <FormField label="Clave ProdServ SAT" error={errors.satClaveProdServ}>
          <Input tabularNums maxLength={8} value={draft.satClaveProdServ} onChange={(e) => update("satClaveProdServ", e.target.value)} disabled={submitting} />
        </FormField>
        <FormField label="Unidad SAT" error={errors.satClaveUnidad}>
          <Input maxLength={3} value={draft.satClaveUnidad} onChange={(e) => update("satClaveUnidad", e.target.value.toUpperCase())} disabled={submitting} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.items.allergens} error={errors.allergenTags}>
          <Input
            placeholder={esMxMessages.catalog.items.allergensPlaceholder}
            value={draft.allergensText}
            onChange={(e) => update("allergensText", e.target.value)}
            disabled={submitting}
          />
        </FormField>
        <FormField label="Orden de aparición" error={errors.sequence}>
          <Input
            tabularNums
            type="number"
            min={0}
            max={9999}
            value={draft.sequence}
            onChange={(e) => update("sequence", e.target.value)}
            disabled={submitting}
          />
        </FormField>
      </div>

      <div className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 sm:grid-cols-2">
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>Alerta médica de alergia</span>
          <Switch checked={draft.hasMedicalAllergyWarning} onCheckedChange={(c) => update("hasMedicalAllergyWarning", c)} disabled={submitting} />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>{esMxMessages.catalog.items.availableInPos}</span>
          <Switch checked={draft.availableInPos} onCheckedChange={(c) => update("availableInPos", c)} disabled={submitting} />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>Disponible en menú QR / tienda</span>
          <Switch checked={draft.availableInSelfOrder} onCheckedChange={(c) => update("availableInSelfOrder", c)} disabled={submitting} />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-[var(--ink-primary)]">
          <span>Platillo activo en catálogo</span>
          <Switch checked={draft.isActive} onCheckedChange={(c) => update("isActive", c)} disabled={submitting} />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
          {esMxMessages.catalog.taxes.taxApplied}
        </h3>
        {taxes.length === 0 ? (
          <p className="text-xs text-[var(--ink-secondary)]">
            No hay impuestos configurados. Agrega impuestos en la pestaña &ldquo;Impuestos y Listas de Precios&rdquo;.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {taxes.filter((t) => t.isActive || draft.taxIds.includes(t.id)).map((tax) => (
              <label
                key={tax.id}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-input)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              >
                <Checkbox
                  checked={draft.taxIds.includes(tax.id)}
                  onCheckedChange={() => toggleTax(tax.id)}
                  disabled={submitting}
                />
                <span className="truncate font-medium">{tax.name}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <MenuItemVariantsAndModifiers
        variants={draft.variants}
        onVariantsChange={(next) => update("variants", next)}
        modifierGroups={modifierGroups}
        selectedModifierGroupIds={draft.modifierGroupIds}
        onToggleModifierGroup={toggleModifierGroup}
        disabled={submitting}
      />
      {errors.variants ? (
        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">{errors.variants}</p>
      ) : null}

      {draft.itemType === "COMBO" ? (
        <>
          <MenuItemComboEditor
            groups={draft.comboGroups}
            onGroupsChange={(next) => update("comboGroups", next)}
            availableItems={comboChoices.filter((c) => c.id !== item?.id)}
            disabled={submitting}
          />
          {errors.comboGroups ? (
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">{errors.comboGroups}</p>
          ) : null}
        </>
      ) : null}

      <SheetFooter className="border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.common.save}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function MenuItemSheet({
  open,
  onOpenChange,
  item,
  categories,
  taxes,
  modifierGroups,
  comboChoices,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {item ? esMxMessages.catalog.items.edit : esMxMessages.catalog.items.new}
          </SheetTitle>
          <SheetDescription>
            Configura precio en MXN, claves SAT, impuestos, modificadores, variantes o grupos de combo.
          </SheetDescription>
        </SheetHeader>

        {open ? (
          <MenuItemSheetForm
            key={item?.id ?? "new"}
            item={item}
            categories={categories}
            taxes={taxes}
            modifierGroups={modifierGroups}
            comboChoices={comboChoices}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
