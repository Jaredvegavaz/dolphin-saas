"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
  toast,
} from "@dolphin/ui";
import {
  deleteCategoryAction,
  upsertCategoryAction,
} from "@/actions/catalog-categories";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { upsertCategorySchema } from "@/schemas/catalog";
import { CATEGORY_COLOR_OPTIONS } from "./catalog-utils";
import { HourSelect } from "./HourSelect";
import { KitchenSelect } from "./KitchenSelect";
import type { CatalogCategoryDto, CatalogCourseTemplateDto, CatalogKitchenDto } from "./types";

const NO_COURSE_SENTINEL = "__no_course__";
const NO_PARENT_SENTINEL = "__no_parent__";
const MORE_FIELDS = [
  "description",
  "availableFromHour",
  "availableUntilHour",
  "defaultCourseTemplateId",
  "sequence",
  "parentId",
] as const;

function CategoryForm({
  category,
  categories,
  courseTemplates,
  kitchens,
  onClose,
  onDelete,
}: {
  category: CatalogCategoryDto | null;
  categories: CatalogCategoryDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  kitchens: CatalogKitchenDto[];
  onClose: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [sequence, setSequence] = useState(String(category?.sequence ?? 10));
  const [availableFromHour, setAvailableFromHour] = useState(
    String(category?.availableFromHour ?? 0),
  );
  const [availableUntilHour, setAvailableUntilHour] = useState(
    String(category?.availableUntilHour ?? 24),
  );
  const [defaultCourseTemplateId, setDefaultCourseTemplateId] = useState(
    category?.defaultCourseTemplateId ?? NO_COURSE_SENTINEL,
  );
  const [parentId, setParentId] = useState(
    category?.parentId ?? NO_PARENT_SENTINEL,
  );
  const [colorToken, setColorToken] = useState(category?.colorToken ?? "teal");
  const initialKitchenId = category?.kitchenStationId ?? null;
  const [kitchenStationId, setKitchenStationId] = useState(initialKitchenId);
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = upsertCategorySchema.safeParse({
      id: category?.id,
      name,
      description: description || null,
      sequence: Number.parseInt(sequence, 10) || 10,
      availableFromHour: Number.parseFloat(availableFromHour),
      availableUntilHour: Number.parseFloat(availableUntilHour),
      defaultCourseTemplateId:
        defaultCourseTemplateId === NO_COURSE_SENTINEL
          ? null
          : defaultCourseTemplateId,
      parentId: parentId === NO_PARENT_SENTINEL ? null : parentId,
      colorToken,
      isActive,
      ...(kitchenStationId !== initialKitchenId ? { kitchenStationId } : {}),
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await upsertCategoryAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        category
          ? `Categoría "${parsed.data.name}" actualizada`
          : `Categoría "${parsed.data.name}" creada`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos guardar la categoría");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <FormField label={esMxMessages.catalog.categories.name} error={errors.name} required>
        <Input
          placeholder={esMxMessages.catalog.categories.namePlaceholder}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <KitchenSelect
          kitchens={kitchens}
          value={kitchenStationId}
          defaultLabel="Todas las cocinas"
          disabled={submitting}
          onChange={setKitchenStationId}
        />
        <FormField label={esMxMessages.catalog.categories.color} error={errors.colorToken}>
          <Select value={colorToken} onValueChange={setColorToken} disabled={submitting}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORY_COLOR_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)]">
        <span>Categoría activa</span>
        <Switch checked={isActive} onCheckedChange={setIsActive} disabled={submitting} />
      </label>

      <MoreOptions
        hint="Descripción, horario, orden y tiempo de servicio"
        hasErrors={MORE_FIELDS.some((field) => Boolean(errors[field]))}
      >
        <FormField label={esMxMessages.catalog.items.description} error={errors.description}>
          <Textarea
            rows={2}
            placeholder="Descripción breve para tu equipo o menú QR"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Se vende desde" error={errors.availableFromHour}>
            <HourSelect value={availableFromHour} from={0} to={23.5} disabled={submitting} onChange={setAvailableFromHour} />
          </FormField>
          <FormField label="Hasta" error={errors.availableUntilHour}>
            <HourSelect value={availableUntilHour} from={0.5} to={24} disabled={submitting} onChange={setAvailableUntilHour} />
          </FormField>
          <FormField label="Tiempo de servicio" error={errors.defaultCourseTemplateId}>
            <Select
              value={defaultCourseTemplateId}
              onValueChange={setDefaultCourseTemplateId}
              disabled={submitting}
            >
              <SelectTrigger>
                <SelectValue placeholder="Sin tiempo asignado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_COURSE_SENTINEL}>Sin tiempo asignado</SelectItem>
                {courseTemplates.map((ct) => (
                  <SelectItem key={ct.id} value={ct.id}>
                    {ct.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={esMxMessages.catalog.categories.sortOrder} error={errors.sequence}>
            <Input
              tabularNums
              type="number"
              min={0}
              max={9999}
              value={sequence}
              onChange={(e) => setSequence(e.target.value)}
              disabled={submitting}
            />
          </FormField>
        </div>

        <FormField label={esMxMessages.catalog.categories.parent} error={errors.parentId}>
          <Select value={parentId} onValueChange={setParentId} disabled={submitting}>
            <SelectTrigger>
              <SelectValue placeholder={esMxMessages.catalog.categories.noParent} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PARENT_SENTINEL}>
                {esMxMessages.catalog.categories.noParent}
              </SelectItem>
              {categories
                .filter((c) => c.id !== category?.id)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </FormField>
        {category ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 self-start text-[var(--status-danger)]"
            disabled={submitting}
            onClick={onDelete}
          >
            Eliminar categoría
          </Button>
        ) : null}
      </MoreOptions>

      <DialogFooter>
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CategoryDialog({
  open,
  onOpenChange,
  category,
  categories,
  courseTemplates,
  kitchens,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: CatalogCategoryDto | null;
  categories: CatalogCategoryDto[];
  courseTemplates: CatalogCourseTemplateDto[];
  kitchens: CatalogKitchenDto[];
}) {
  const [deleteTarget, setDeleteTarget] = useState<CatalogCategoryDto | null>(null);
  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {category
              ? esMxMessages.catalog.categories.edit
              : esMxMessages.catalog.categories.new}
          </DialogTitle>
          <DialogDescription>
            Agrupa platillos parecidos para encontrarlos rápido al vender.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <CategoryForm
            key={category?.id ?? "new"}
            category={category}
            categories={categories}
            courseTemplates={courseTemplates}
            kitchens={kitchens}
            onClose={() => onOpenChange(false)}
            onDelete={() => {
              onOpenChange(false);
              setDeleteTarget(category);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
    <DeleteCategoryDialog category={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </>
  );
}

function DeleteCategoryDialog({
  category,
  onClose,
}: {
  category: CatalogCategoryDto | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function handleConfirm() {
    if (!category) return;
    setSubmitting(true);
    try {
      const res = await deleteCategoryAction({ categoryId: category.id });
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(`Categoría "${category.name}" eliminada`);
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos eliminar la categoría");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={category !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Eliminar categoría</DialogTitle>
          <DialogDescription>
            {category
              ? `¿Deseas eliminar "${category.name}"? Esta acción no se puede deshacer.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
            {esMxMessages.common.cancel}
          </Button>
          <Button type="button" variant="danger" loading={submitting} onClick={handleConfirm}>
            {esMxMessages.common.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
