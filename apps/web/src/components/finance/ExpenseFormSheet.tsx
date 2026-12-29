"use client";

import { useState, type FormEvent } from "react";
import { getTodayDateString } from "@dolphin/domain";
import { formatCurrency } from "@dolphin/i18n";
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
import { recordExpenseAction } from "@/actions/finance-expenses";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_BY_CODE,
  parsePesosToCents,
  splitExpenseTotal,
  type ExpenseCategoryCode,
  type ExpensePaidByValue,
} from "@/schemas/finance";
import type { AccountMoveDto, EmployeeOptionDto, ExpenseClaimDto } from "./types";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

const copy = esMxMessages.finance.expenses;
const NOBODY = "__none__";

interface ExpenseFormProps {
  timeZone: string;
  employees: EmployeeOptionDto[];
  onCreated: (expense: ExpenseClaimDto, move: AccountMoveDto) => void;
}

export function ExpenseFormSheet({
  open,
  onOpenChange,
  ...form
}: ExpenseFormProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{copy.newExpense}</SheetTitle>
          <SheetDescription>Qué pagaste y cuánto fue.</SheetDescription>
        </SheetHeader>
        {open ? <ExpenseForm {...form} onClose={() => onOpenChange(false)} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function ExpenseForm({
  timeZone,
  employees,
  onCreated,
  onClose,
}: ExpenseFormProps & { onClose: () => void }) {
  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [categoryCode, setCategoryCode] = useState<ExpenseCategoryCode | null>(null);
  const [paidBy, setPaidBy] = useState<ExpensePaidByValue>("COMPANY_CASH_DRAWER");
  const [employeeId, setEmployeeId] = useState(NOBODY);
  const [hasInvoice, setHasInvoice] = useState(false);
  const [expenseDate, setExpenseDate] = useState(() => getTodayDateString(timeZone));
  const [supplierName, setSupplierName] = useState("");
  const [supplierRfc, setSupplierRfc] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const category = categoryCode ? EXPENSE_CATEGORY_BY_CODE[categoryCode] : null;
  const totalCents = parsePesosToCents(total) ?? 0;
  const canHaveInvoice = category?.isDeductible ?? true;
  const includesIva = canHaveInvoice && hasInvoice;
  const { ivaCents } = splitExpenseTotal(totalCents, includesIva);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (totalCents <= 0) {
      setError("Escribe cuánto pagaste.");
      return;
    }
    if (!categoryCode) {
      setError("Elige qué tipo de gasto fue.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await recordExpenseAction({
        categoryAccountCode: categoryCode,
        description,
        expenseDate,
        totalCents,
        includeIva16: includesIva,
        paidBy,
        employeeId: paidBy === "EMPLOYEE_REIMBURSE" && employeeId !== NOBODY ? employeeId : null,
        supplierName: supplierName || null,
        supplierRfc: supplierRfc || null,
        cfdiUuid: invoiceId || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(copy.saved);
      onCreated(result.data.expense, result.data.move);
      onClose();
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 pb-4">
      <FormField label="¿Qué pagaste?" htmlFor="expense-what" required>
        <Input
          id="expense-what"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ej. Gas, jabón, reparación del refrigerador"
          maxLength={200}
          required
        />
      </FormField>

      <FormField label="¿Cuánto pagaste en total?" htmlFor="expense-total" required>
        <Input
          id="expense-total"
          inputMode="decimal"
          value={total}
          onChange={(event) => {
            setTotal(event.target.value);
            setError(null);
          }}
          placeholder="0.00"
          className="tabular-nums"
          required
        />
      </FormField>

      <FormField label={copy.category} htmlFor="expense-category" hint={category?.hint} required>
        <Select
          value={categoryCode ?? ""}
          onValueChange={(value) => {
            setCategoryCode(value as ExpenseCategoryCode);
            setError(null);
          }}
        >
          <SelectTrigger id="expense-category">
            <SelectValue placeholder="Elige" />
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        label={copy.paymentSource}
        htmlFor="expense-paid-by"
        hint={
          paidBy === "COMPANY_CASH_DRAWER"
            ? "Si lo sacaste de la caja abierta, anota también la salida en Caja para que el corte cuadre."
            : undefined
        }
      >
        <Select
          value={paidBy}
          onValueChange={(value) => setPaidBy(value as ExpensePaidByValue)}
        >
          <SelectTrigger id="expense-paid-by">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="COMPANY_CASH_DRAWER">{copy.sources.cashDrawer}</SelectItem>
            <SelectItem value="COMPANY_BANK">{copy.sources.bank}</SelectItem>
            <SelectItem value="EMPLOYEE_REIMBURSE">{copy.sources.reimburse}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      {paidBy === "EMPLOYEE_REIMBURSE" ? (
        <FormField label="¿A quién le debes?" htmlFor="expense-employee">
          <Select value={employeeId} onValueChange={setEmployeeId}>
            <SelectTrigger id="expense-employee">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NOBODY}>Sin especificar</SelectItem>
              {employees.map((employee) => (
                <SelectItem key={employee.id} value={employee.id}>
                  {employee.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}

      {canHaveInvoice ? (
        <SettingRow
          label="Tengo factura con IVA"
          description={
            includesIva && totalCents > 0
              ? `De lo que pagaste, ${formatCurrency(ivaCents)} son de IVA.`
              : "Separa el IVA para tu contador."
          }
          checked={hasInvoice}
          disabled={saving}
          onCheckedChange={setHasInvoice}
        />
      ) : null}

      <MoreOptions
        hint="Fecha, proveedor y datos de la factura"
        hasErrors={error !== null && Boolean(supplierRfc || invoiceId)}
      >
        <FormField label={copy.date} htmlFor="expense-date" required>
          <Input
            id="expense-date"
            type="date"
            value={expenseDate}
            onChange={(event) => setExpenseDate(event.target.value)}
            className="tabular-nums"
            required
          />
        </FormField>
        <FormField label="Proveedor" htmlFor="expense-supplier">
          <Input
            id="expense-supplier"
            value={supplierName}
            onChange={(event) => setSupplierName(event.target.value)}
          />
        </FormField>
        <FormField label="RFC del proveedor" htmlFor="expense-rfc">
          <Input
            id="expense-rfc"
            value={supplierRfc}
            onChange={(event) => setSupplierRfc(event.target.value.toUpperCase())}
            className="uppercase"
          />
        </FormField>
        <FormField
          label="Folio fiscal de la factura"
          htmlFor="expense-invoice"
          hint="El código largo que viene en la factura, también llamado UUID."
        >
          <Input
            id="expense-invoice"
            value={invoiceId}
            onChange={(event) => setInvoiceId(event.target.value)}
          />
        </FormField>
      </MoreOptions>

      <FormError message={error} />

      <SheetFooter className="mt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {copy.saveExpense}
        </Button>
      </SheetFooter>
    </form>
  );
}
