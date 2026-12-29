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
  toast,
} from "@dolphin/ui";
import { upsertCategoryAction } from "@/actions/catalog-categories";
import { upsertMenuItemAction } from "@/actions/catalog-items";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { upsertCategorySchema } from "@/schemas/catalog";
import { DishAvailability, type DishAvailabilityHandlers } from "./DishAvailability";
import { MenuItemAdvancedFields } from "./MenuItemAdvancedFields";
import { MenuItemComboEditor } from "./MenuItemComboEditor";
import {
  buildMenuItemPayload,
  createInitialMenuItemDraft,
  NEW_CATEGORY_SENTINEL,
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
import { reportActionFailure } from "@/lib/action-failure";

function describeChoices(draft: MenuItemFormDraft): string {
  const sizes = draft.variants.length;
  const groups = draft.modifierGroupIds.length;
  if (sizes === 0 && groups === 0) return "Media orden, término de la carne, salsas, extras";
  return [
    sizes > 0 ? `${sizes} ${sizes === 1 ? "tamaño" : "tamaños"}` : null,
    groups > 0 ? `${groups} ${groups === 1 ? "grupo de opciones" : "grupos de opciones"}` : null,
  ]
    .filter(Boolean)
    .join(" y ");
}

function MenuItemSheetForm({
  item,
  categories,
  taxes,
  modifierGroups,
  comboChoices,
  kitchens,
  newItemType,
  availability,
  onClose,
}: {
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
  kitchens: CatalogKitchenDto[];
  newItemType: MenuItemType;
  availability: DishAvailabilityHandlers;
  onClose: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<MenuItemFormDraft>(() =>
    createInitialMenuItemDraft(item, taxes, newItemType),
  );
  const [newCategory, setNewCategory] = useState("");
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

  const createsCategory = draft.categoryId === NEW_CATEGORY_SENTINEL;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const category = createsCategory
      ? upsertCategorySchema.safeParse({ name: newCategory })
      : null;
    if (category && !category.success) {
      setErrors({ newCategory: "Escribe el nombre de la categoría" });
      return;
    }
    const built = buildMenuItemPayload(
      createsCategory ? { ...draft, categoryId: NO_CATEGORY_SENTINEL } : draft,
      item,
    );
    if (!built.ok) {
      setErrors(built.errors);
      toast.error(built.message);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      if (category?.success) {
        const created = await upsertCategoryAction(category.data);
        if (!created.ok) {
          toast.error(created.error);
          setSubmitting(false);
          return;
        }
        built.data.categoryId = created.data.categoryId;
        // If the dish fails to save, a retry must not create the category again.
        update("categoryId", created.data.categoryId);
        router.refresh();
      }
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
    } catch (error) {
      reportActionFailure(error);
    } finally {
      setSubmitting(false);
    }
  }

  const priceIsFromSizes = draft.variants.length > 0;

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-5">
      {item ? <DishAvailability item={item} {...availability} /> : null}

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
              <SelectItem value={NEW_CATEGORY_SENTINEL}>Crear una categoría</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      {createsCategory ? (
        <FormField label="Nombre de la categoría" error={errors.newCategory} required>
          <Input
            autoFocus
            placeholder={esMxMessages.catalog.categories.namePlaceholder}
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            disabled={submitting}
          />
        </FormField>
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
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
              {errors.comboGroups}
            </p>
          ) : null}
        </>
      ) : null}

      <MoreOptions
        title="Tamaños y opciones"
        hint={describeChoices(draft)}
        hasErrors={Boolean(errors.variants)}
      >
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
      </MoreOptions>

      <MenuItemAdvancedFields
        draft={draft}
        errors={errors}
        taxes={taxes}
        kitchens={kitchens}
        categoryKitchenName={categoryKitchen?.name ?? null}
        disabled={submitting}
        onUpdate={update}
      />

      <SheetFooter className="border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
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
  newItemType = "CONSUMABLE",
  availability,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CatalogMenuItemDto | null;
  categories: CatalogCategoryDto[];
  taxes: CatalogTaxDto[];
  modifierGroups: CatalogModifierGroupDto[];
  comboChoices: CatalogMenuItemDto[];
  kitchens: CatalogKitchenDto[];
  newItemType?: MenuItemType;
  availability: DishAvailabilityHandlers;
}) {
  const isNewCombo = !item && newItemType === "COMBO";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {item
              ? esMxMessages.catalog.items.edit
              : isNewCombo
                ? "Nuevo combo"
                : esMxMessages.catalog.items.new}
          </SheetTitle>
          <SheetDescription>
            {isNewCombo
              ? "Junta varios platillos en un solo precio."
              : item
                ? `Datos de ${item.name}`
                : "Con nombre y precio ya lo puedes vender."}
          </SheetDescription>
        </SheetHeader>

        {open ? (
          <MenuItemSheetForm
            key={item?.id ?? newItemType}
            item={item}
            categories={categories}
            taxes={taxes}
            modifierGroups={modifierGroups}
            comboChoices={comboChoices}
            kitchens={kitchens}
            newItemType={newItemType}
            availability={availability}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
