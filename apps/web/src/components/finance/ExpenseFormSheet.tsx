"use client";

import { useState, type FormEvent } from "react";
import { applyBasisPoints, getTodayDateString } from "@dolphin/domain";
import { formatCurrency } from "@dolphin/i18n";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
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
  toast,
} from "@dolphin/ui";
import { recordExpenseAction } from "@/actions/finance-expenses";
import { esMxMessages } from "@/lib/i18n";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_BY_CODE,
  parsePesosToCents,
  type ExpenseCategoryCode,
  type ExpensePaidByValue,
} from "@/schemas/finance";
import type {
  AccountMoveDto,
  EmployeeOptionDto,
  ExpenseClaimDto,
} from "./types";

interface ExpenseFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timeZone: string;
  employees: EmployeeOptionDto[];
  onCreated: (expense: ExpenseClaimDto, move: AccountMoveDto) => void;
}

function ExpenseFormBody({
  timeZone,
  employees,
  onCreated,
  onClose,
}: {
  timeZone: string;
  employees: EmployeeOptionDto[];
  onCreated: (expense: ExpenseClaimDto, move: AccountMoveDto) => void;
  onClose: () => void;
}) {
  const [categoryAccountCode, setCategoryAccountCode] =
    useState<ExpenseCategoryCode>("601.54.01");
  const [description, setDescription] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    getTodayDateString(timeZone),
  );
  const [subtotalPesos, setSubtotalPesos] = useState("");
  const [includeIva16, setIncludeIva16] = useState(true);
  const [paidBy, setPaidBy] = useState<ExpensePaidByValue>(
    "COMPANY_CASH_DRAWER",
  );
  const [employeeId, setEmployeeId] = useState<string>(
    employees[0]?.id ?? "__none__",
  );
  const [supplierName, setSupplierName] = useState("");
  const [supplierRfc, setSupplierRfc] = useState("");
  const [cfdiUuid, setCfdiUuid] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const categoryMeta = EXPENSE_CATEGORY_BY_CODE[categoryAccountCode];
  const parsedSubtotalCents = parsePesosToCents(subtotalPesos) ?? 0;
  const effectiveIva = categoryMeta.isDeductible && includeIva16;
  const previewIvaCents = effectiveIva
    ? applyBasisPoints(parsedSubtotalCents, 1600)
    : 0;
  const previewTotalCents = parsedSubtotalCents + previewIvaCents;

  function handleCategoryChange(val: ExpenseCategoryCode) {
    setCategoryAccountCode(val);
    if (val === "601.83.01") {
      setIncludeIva16(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const subtotalCents = parsePesosToCents(subtotalPesos);
    if (subtotalCents === null || subtotalCents <= 0) {
      toast.error("Ingresa un subtotal válido mayor a $0.00 MXN");
      return;
    }

    setSubmitting(true);
    try {
      const res = await recordExpenseAction({
        categoryAccountCode,
        description,
        expenseDate,
        subtotalCents,
        includeIva16: effectiveIva,
        paidBy,
        employeeId:
          paidBy === "EMPLOYEE_REIMBURSE" && employeeId !== "__none__"
            ? employeeId
            : null,
        supplierName: supplierName || null,
        supplierRfc: supplierRfc || null,
        cfdiUuid: cfdiUuid || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `${esMxMessages.finance.expenses.saved} (${res.data.move.moveNumber})`,
      );
      onCreated(res.data.expense, res.data.move);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 pb-4">
      <FormField
        label={esMxMessages.finance.expenses.category}
        hint={categoryMeta.hint}
        required
      >
        <Select
          value={categoryAccountCode}
          onValueChange={(v) => handleCategoryChange(v as ExpenseCategoryCode)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((cat) => (
              <SelectItem key={cat.code} value={cat.code}>
                {cat.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label={esMxMessages.finance.expenses.description} required>
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ej. Compra de insumos de limpieza o reparación de cámara"
          required
        />
      </FormField>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Subtotal (MXN)" required>
          <Input
            type="text"
            inputMode="decimal"
            value={subtotalPesos}
            onChange={(e) => setSubtotalPesos(e.target.value)}
            placeholder="0.00"
            className="tabular-nums"
            required
          />
        </FormField>

        <FormField label={esMxMessages.finance.expenses.date} required>
          <Input
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="tabular-nums"
            required
          />
        </FormField>
      </div>

      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-2.5 p-3.5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              Desglosar IVA acreditable (16%)
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">
              {categoryMeta.isDeductible
                ? "Genera partida en cuenta 119.01.01 IVA pendiente/acreditable."
                : "Cuenta 601.83.01 absorbe el total como gasto no deducible."}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={categoryMeta.isDeductible ? "available" : "warning"}
              size="sm"
            >
              {categoryMeta.isDeductible
                ? esMxMessages.finance.expenses.deductible
                : esMxMessages.finance.expenses.nonDeductible}
            </Badge>
            <Switch
              checked={effectiveIva}
              disabled={!categoryMeta.isDeductible}
              onCheckedChange={setIncludeIva16}
              aria-label="Desglosar IVA 16%"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-xs">
          <div>
            <p className="text-[var(--ink-secondary)]">Subtotal</p>
            <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatCurrency(parsedSubtotalCents)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-secondary)]">IVA 16%</p>
            <p className="tabular-nums font-semibold text-[var(--ink-primary)]">
              {formatCurrency(previewIvaCents)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-secondary)]">Total póliza</p>
            <p className="tabular-nums font-semibold text-[var(--accent-secondary)]">
              {formatCurrency(previewTotalCents)}
            </p>
          </div>
        </div>
      </GlassPanel>

      <FormField label={esMxMessages.finance.expenses.paymentSource} required>
        <Select
          value={paidBy}
          onValueChange={(v) => setPaidBy(v as ExpensePaidByValue)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="COMPANY_CASH_DRAWER">
              {esMxMessages.finance.expenses.sources.cashDrawer}
            </SelectItem>
            <SelectItem value="COMPANY_BANK">
              {esMxMessages.finance.expenses.sources.bank}
            </SelectItem>
            <SelectItem value="EMPLOYEE_REIMBURSE">
              {esMxMessages.finance.expenses.sources.reimburse}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      {paidBy === "EMPLOYEE_REIMBURSE" ? (
        <FormField label="Colaborador por reembolsar">
          <Select value={employeeId} onValueChange={setEmployeeId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona colaborador" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Sin especificar</SelectItem>
              {employees.map((emp) => (
                <SelectItem key={emp.id} value={emp.id}>
                  {emp.fullName}
                  {emp.badgeCode ? ` (${emp.badgeCode})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Proveedor (opcional)">
          <Input
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            placeholder="Ej. Proveedora Limpia MX"
          />
        </FormField>

        <FormField label="RFC proveedor (opcional)">
          <Input
            value={supplierRfc}
            onChange={(e) => setSupplierRfc(e.target.value.toUpperCase())}
            placeholder="PLM180512XY9"
            className="font-mono uppercase"
          />
        </FormField>
      </div>

      <FormField
        label="UUID CFDI del proveedor (opcional)"
        hint="Si adjuntas UUID fiscal se marcará con comprobante CFDI."
      >
        <Input
          value={cfdiUuid}
          onChange={(e) => setCfdiUuid(e.target.value)}
          placeholder="8f4b2a10-6c7d-4e9a-b1f2-1234567890ab"
          className="font-mono text-xs"
        />
      </FormField>

      <SheetFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.finance.expenses.saveExpense}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function ExpenseFormSheet({
  open,
  onOpenChange,
  timeZone,
  employees,
  onCreated,
}: ExpenseFormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{esMxMessages.finance.expenses.newExpense}</SheetTitle>
          <SheetDescription>
            Registra el gasto y genera automáticamente su póliza contable cuadrada en el diario COMP.
          </SheetDescription>
        </SheetHeader>
        {open ? (
          <ExpenseFormBody
            timeZone={timeZone}
            employees={employees}
            onCreated={onCreated}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
