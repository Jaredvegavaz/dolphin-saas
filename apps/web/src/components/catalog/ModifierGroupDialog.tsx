"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ModifierSelectionType } from "@dolphin/db";
import { Plus } from "lucide-react";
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
  toast,
} from "@dolphin/ui";
import { upsertModifierGroupAction } from "@/actions/catalog-modifiers";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import {
  formatCentsToInput,
  parsePesosToCents,
  upsertModifierGroupSchema,
} from "@/schemas/catalog";
import {
  ModifierOptionCard,
  type ModifierOptionDraft,
} from "./ModifierOptionCard";
import { DeleteModifierGroupDialog } from "./DeleteModifierGroupDialog";
import type { CatalogModifierGroupDto } from "./types";
import { reportActionFailure } from "@/lib/action-failure";

function createInitialOptions(group: CatalogModifierGroupDto | null): ModifierOptionDraft[] {
  if (!group || group.options.length === 0) {
    return [
      {
        clientKey: `opt-${Date.now()}-0`,
        name: "",
        priceExtraPesos: "0.00",
        excludedKeys: [],
        sequence: 10,
        isActive: true,
      },
    ];
  }
  return group.options.map((opt) => ({
    clientKey: opt.id,
    id: opt.id,
    name: opt.name,
    priceExtraPesos: formatCentsToInput(opt.priceExtraCents),
    excludedKeys: [...opt.excludedOptionIds],
    sequence: opt.sequence,
    isActive: opt.isActive,
  }));
}

function ModifierGroupForm({
  group,
  onClose,
  onDelete,
}: {
  group: CatalogModifierGroupDto | null;
  onClose: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(group?.name ?? "");
  const [selectionType, setSelectionType] = useState<ModifierSelectionType>(
    group?.selectionType ?? "SINGLE",
  );
  const [isRequired, setIsRequired] = useState(
    group ? group.isRequired || group.minSelect > 0 : false,
  );
  const [minSelect, setMinSelect] = useState(String(group?.minSelect ?? 0));
  const [maxSelect, setMaxSelect] = useState(String(group?.maxSelect ?? 1));
  const [sequence, setSequence] = useState(String(group?.sequence ?? 10));
  const [options, setOptions] = useState<ModifierOptionDraft[]>(() =>
    createInitialOptions(group),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function addOption() {
    setOptions((prev) => [
      ...prev,
      {
        clientKey: `opt-${Date.now()}-${prev.length}`,
        name: "",
        priceExtraPesos: "0.00",
        excludedKeys: [],
        sequence: (prev.length + 1) * 10,
        isActive: true,
      },
    ]);
  }

  function updateOption(key: string, patch: Partial<ModifierOptionDraft>) {
    setOptions((prev) => prev.map((o) => (o.clientKey === key ? { ...o, ...patch } : o)));
  }

  function removeOption(key: string) {
    setOptions((prev) =>
      prev
        .filter((o) => o.clientKey !== key)
        .map((o) => ({
          ...o,
          excludedKeys: o.excludedKeys.filter((k) => k !== key),
        })),
    );
  }

  function toggleExclusion(sourceKey: string, targetKey: string) {
    setOptions((prev) => {
      const source = prev.find((o) => o.clientKey === sourceKey);
      const alreadyExcluded = source?.excludedKeys.includes(targetKey) ?? false;
      return prev.map((o) => {
        if (o.clientKey === sourceKey) {
          return {
            ...o,
            excludedKeys: alreadyExcluded
              ? o.excludedKeys.filter((k) => k !== targetKey)
              : [...o.excludedKeys, targetKey],
          };
        }
        if (o.clientKey === targetKey) {
          return {
            ...o,
            excludedKeys: alreadyExcluded
              ? o.excludedKeys.filter((k) => k !== sourceKey)
              : [...o.excludedKeys.filter((k) => k !== sourceKey), sourceKey],
          };
        }
        return o;
      });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mappedOptions = [];
    for (const [idx, opt] of options.entries()) {
      const cents = parsePesosToCents(opt.priceExtraPesos || "0");
      if (cents === null) {
        setErrors({ options: `Precio extra inválido en "${opt.name || "opción"}"` });
        return;
      }
      mappedOptions.push({
        id: opt.id,
        clientKey: opt.clientKey,
        name: opt.name,
        priceExtraCents: cents,
        excludedKeys: opt.excludedKeys,
        sequence: (idx + 1) * 10,
        isActive: opt.isActive,
      });
    }

    const parsed = upsertModifierGroupSchema.safeParse({
      id: group?.id,
      name,
      selectionType,
      minSelect: Number.parseInt(minSelect, 10) || 0,
      maxSelect: Number.parseInt(maxSelect, 10) || 1,
      isRequired,
      sequence: Number.parseInt(sequence, 10) || 10,
      options: mappedOptions,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      toast.error(parsed.error.issues[0]?.message ?? "Revisa el grupo de opciones");
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await upsertModifierGroupAction(parsed.data);
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        group
          ? `Grupo "${parsed.data.name}" actualizado`
          : `Grupo "${parsed.data.name}" creado`,
      );
      onClose();
      router.refresh();
    } catch (error) {
      reportActionFailure(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.catalog.modifiers.groupName} error={errors.name} required>
          <Input
            placeholder={esMxMessages.catalog.modifiers.groupNamePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField label={esMxMessages.catalog.modifiers.selectionType}>
          <Select
            value={selectionType}
            onValueChange={(val) => {
              const next = val as ModifierSelectionType;
              setSelectionType(next);
              if (next === "SINGLE") {
                setMaxSelect("1");
                if (Number.parseInt(minSelect, 10) > 1) setMinSelect("1");
              }
            }}
            disabled={submitting}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="SINGLE">{esMxMessages.catalog.modifiers.singleChoice}</SelectItem>
              <SelectItem value="MULTI">{esMxMessages.catalog.modifiers.multipleChoice}</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)]">
        <span>El cliente tiene que elegir</span>
        <Switch
          checked={isRequired}
          onCheckedChange={(checked) => {
            setIsRequired(checked);
            const min = Number.parseInt(minSelect, 10) || 0;
            if (checked && min < 1) setMinSelect("1");
            if (!checked) setMinSelect("0");
          }}
          disabled={submitting}
        />
      </label>

      {selectionType === "MULTI" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={esMxMessages.catalog.modifiers.minSelections} error={errors.minSelect}>
            <Input
              tabularNums
              type="number"
              min={0}
              max={20}
              value={minSelect}
              onChange={(e) => {
                  setMinSelect(e.target.value);
                  setIsRequired((Number.parseInt(e.target.value, 10) || 0) > 0);
                }}
              disabled={submitting}
            />
          </FormField>
          <FormField label={esMxMessages.catalog.modifiers.maxSelections} error={errors.maxSelect}>
            <Input
              tabularNums
              type="number"
              min={1}
              max={20}
              value={maxSelect}
              onChange={(e) => setMaxSelect(e.target.value)}
              disabled={submitting}
            />
          </FormField>
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--ink-primary)]">Opciones del grupo</span>
          <Button type="button" variant="glass" size="sm" shape="control" disabled={submitting} onClick={addOption}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.catalog.modifiers.addOption}</span>
          </Button>
        </div>

        {options.map((opt) => (
          <ModifierOptionCard
            key={opt.clientKey}
            option={opt}
            siblings={options.filter((other) => other.clientKey !== opt.clientKey)}
            canDelete={options.length > 1}
            disabled={submitting}
            onUpdate={(patch) => updateOption(opt.clientKey, patch)}
            onRemove={() => removeOption(opt.clientKey)}
            onToggleExclusion={(targetKey) => toggleExclusion(opt.clientKey, targetKey)}
          />
        ))}

        {errors.options ? (
          <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">{errors.options}</p>
        ) : null}
      </div>

      <MoreOptions hint="Orden en que aparece" hasErrors={Boolean(errors.sequence)}>
        <FormField label="Orden en la lista" error={errors.sequence}>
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
        {group ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 self-start text-[var(--status-danger)]"
            disabled={submitting}
            onClick={onDelete}
          >
            Eliminar grupo
          </Button>
        ) : null}
      </MoreOptions>

      <DialogFooter>
        <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ModifierGroupDialog({
  open,
  onOpenChange,
  group,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: CatalogModifierGroupDto | null;
}) {
  const [deleteTarget, setDeleteTarget] = useState<CatalogModifierGroupDto | null>(null);
  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {group ? esMxMessages.catalog.modifiers.editGroup : esMxMessages.catalog.modifiers.newGroup}
          </DialogTitle>
          <DialogDescription>
            Úsalo en todos los platillos que lleven estas opciones.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <ModifierGroupForm
            key={group?.id ?? "new"}
            group={group}
            onClose={() => onOpenChange(false)}
            onDelete={() => {
              onOpenChange(false);
              setDeleteTarget(group);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
    <DeleteModifierGroupDialog group={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </>
  );
}
