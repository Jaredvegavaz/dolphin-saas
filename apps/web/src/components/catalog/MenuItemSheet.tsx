"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MenuItemType } from "@dolphin/db";
import {
  Button,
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
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertMenuItemAction } from "@/actions/catalog-items";
import { esMxMessages } from "@/lib/i18n";
import { ITEM_TYPE_LABELS } from "./catalog-utils";
import { KitchenSelect } from "./KitchenSelect";
import { MenuItemAdvancedFields } from "./MenuItemAdvancedFields";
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
  CatalogKitchenDto,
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
  kitchens,
  onClose,
}: {
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
  kitchens: CatalogKitchenDto[];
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

  function toggleModifierGroup(groupId: string) {
    setDraft((prev) => ({
      ...prev,
      modifierGroupIds: prev.modifierGroupIds.includes(groupId)
        ? prev.modifierGroupIds.filter((id) => id !== groupId)
        : [...prev.modifierGroupIds, groupId],
    }));
  }

  const categoryKitchenId = categories.find((c) => c.id === draft.categoryId)?.kitchenStationId;
  const categoryKitchen = kitchens.find((kitchen) => kitchen.id === categoryKitchenId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const built = buildMenuItemPayload(draft, item);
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
          : `Platillo "${built.data.name}" agregado al menú`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar el platillo");
    } finally {
      setSubmitting(false);
    }
  }

  const priceIsFromSizes = draft.variants.length > 0;

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-5">
      <FormField label={esMxMessages.catalog.items.name} error={errors.name} required>
        <Input
          placeholder={esMxMessages.catalog.items.namePlaceholder}
          value={draft.name}
          onChange={(e) => update("name", e.target.value)}
          disabled={submitting}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Precio"
          hint={priceIsFromSizes ? "Al vender se cobra el precio de cada tamaño" : undefined}
          error={errors.basePriceCents}
          required
        >
          <Input
            tabularNums
            inputMode="decimal"
            placeholder="185.00"
            value={draft.basePricePesos}
            onChange={(e) => update("basePricePesos", e.target.value)}
            disabled={submitting}
          />
        </FormField>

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

        <FormField label="Tipo" error={errors.itemType}>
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

        {draft.itemType === "COMBO" ? null : (
          <KitchenSelect
            kitchens={kitchens}
            value={draft.kitchenStationId}
            defaultLabel={
              categoryKitchen ? `${categoryKitchen.name} (por su categoría)` : "Todas las cocinas"
            }
            disabled={submitting}
            onChange={(stationId) => update("kitchenStationId", stationId)}
          />
        )}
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

      <FormField label="Foto (enlace)" error={errors.imageUrl}>
        <Input
          type="url"
          placeholder="https://..."
          value={draft.imageUrl}
          onChange={(e) => update("imageUrl", e.target.value)}
          disabled={submitting}
        />
      </FormField>

      {draft.itemType === "COMBO" ? (
        <>
          <MenuItemComboEditor
            groups={draft.comboGroups}
            onGroupsChange={(next) => update("comboGroups", next)}
            availableItems={comboChoices.filter((c) => c.id !== item?.id)}
            disabled={submitting}
          />
          {errors.comboGroups ? (
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
              {errors.comboGroups}
            </p>
          ) : null}
        </>
      ) : null}

      <MenuItemVariantsAndModifiers
        variants={draft.variants}
        onVariantsChange={(next) => update("variants", next)}
        modifierGroups={modifierGroups}
        selectedModifierGroupIds={draft.modifierGroupIds}
        onToggleModifierGroup={toggleModifierGroup}
        disabled={submitting}
      />
      {errors.variants ? (
        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
          {errors.variants}
        </p>
      ) : null}

      <MenuItemAdvancedFields
        draft={draft}
        errors={errors}
        taxes={taxes}
        disabled={submitting}
        onUpdate={update}
      />

      <SheetFooter className="border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {item ? "Guardar cambios" : "Crear platillo"}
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
  kitchens,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
  kitchens: CatalogKitchenDto[];
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {item ? esMxMessages.catalog.items.edit : esMxMessages.catalog.items.new}
          </SheetTitle>
          <SheetDescription>
            Con nombre y precio ya lo puedes vender.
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
            kitchens={kitchens}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
