"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { GlassPanel, PillBar, toast, type PillBarItem } from "@dolphin/ui";
import { getFinanceOverviewAction } from "@/actions/finance-queries";
import { postShiftToLedgerAction } from "@/actions/finance-shift-posting";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import type { FinanceDateRangeKey } from "@/schemas/finance";
import { ExpenseFormSheet } from "./ExpenseFormSheet";
import { FinanceAccountingTab } from "./FinanceAccountingTab";
import { FinanceCfdiTab } from "./FinanceCfdiTab";
import { FinanceExpensesTab } from "./FinanceExpensesTab";
import { FinanceSummaryTab } from "./FinanceSummaryTab";
import type {
  AccountMoveDto,
  CfdiDocumentDto,
  ExpenseClaimDto,
  FinanceTabKey,
  FinanceWorkspaceData,
  FiscalConfigDto,
} from "./types";

const TABS: PillBarItem[] = [
  { id: "summary", label: "Resumen" },
  { id: "expenses", label: "Gastos" },
  { id: "cfdi", label: "Facturas" },
  { id: "ledger", label: "Para tu contador" },
];

export function FinanceWorkspaceClient({
  data,
}: {
  data: FinanceWorkspaceData;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FinanceTabKey>("summary");
  const [overview, setOverview] = useState(data.overview);
  const [loadingRange, setLoadingRange] = useState(false);
  const [moves, setMoves] = useState(data.moves);
  const [pendingShifts, setPendingShifts] = useState(data.pendingShifts);
  const [expenses, setExpenses] = useState(data.expenses);
  const [fiscalConfig, setFiscalConfig] = useState(data.fiscalConfig);
  const [eligibleGlobalOrders, setEligibleGlobalOrders] = useState(
    data.eligibleGlobalOrders,
  );
  const [cfdis, setCfdis] = useState(data.cfdis);
  const [posting, setPosting] = useState(false);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);

  async function refreshOverview(range: FinanceDateRangeKey) {
    setLoadingRange(true);
    try {
      const res = await getFinanceOverviewAction(range);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setOverview(res.data);
    } finally {
      setLoadingRange(false);
    }
  }

  function handleShiftPosted(
    postedSessionIds: string[],
    createdMoves: AccountMoveDto[],
  ) {
    const postedSet = new Set(postedSessionIds);
    setPendingShifts((prev) => prev.filter((s) => !postedSet.has(s.id)));
    setMoves((prev) => [...createdMoves, ...prev]);
    void refreshOverview(overview.range);
    router.refresh();
  }

  function handleExpenseCreated(
    expense: ExpenseClaimDto,
    move: AccountMoveDto,
  ) {
    setExpenses((prev) => [expense, ...prev]);
    setMoves((prev) => [move, ...prev]);
    void refreshOverview(overview.range);
    router.refresh();
  }

  function handleFiscalConfigSaved(config: FiscalConfigDto) {
    setFiscalConfig(config);
    router.refresh();
  }

  function handleGlobalStamped(doc: CfdiDocumentDto, includedOrderIds: string[]) {
    const stampedSet = new Set(includedOrderIds);
    setEligibleGlobalOrders((prev) =>
      prev.filter((o) => !stampedSet.has(o.id)),
    );
    setCfdis((prev) => [doc, ...prev]);
    setFiscalConfig((prev) =>
      prev ? { ...prev, nextFolio: prev.nextFolio + 1 } : prev,
    );
    router.refresh();
  }

  function handleCfdiCancelled(updated: CfdiDocumentDto) {
    setCfdis((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    router.refresh();
  }

  async function postPending() {
    setPosting(true);
    try {
      const result = await postShiftToLedgerAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      handleShiftPosted(result.data.postedSessionIds, result.data.createdMoves);
      toast.success("Listo, ya están sumados");
    } finally {
      setPosting(false);
    }
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title={esMxMessages.finance.title}
        primary={
          activeTab === "cfdi"
            ? null
            : {
                label: esMxMessages.finance.expenses.newExpense,
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setExpenseSheetOpen(true),
              }
        }
      />

      <PillBar
        items={TABS}
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as FinanceTabKey)}
        ariaLabel="Secciones de Finanzas"
        className="max-w-full self-start"
      />

      {activeTab === "summary" ? (
        <FinanceSummaryTab
          overview={overview}
          pendingShiftsCount={pendingShifts.length}
          loading={loadingRange}
          posting={posting}
          onSelectRange={refreshOverview}
          onPostPending={() => void postPending()}
        />
      ) : null}

      {activeTab === "expenses" ? (
        <FinanceExpensesTab expenses={expenses} timeZone={data.activeLocation.timezone} />
      ) : null}

      {activeTab === "cfdi" ? (
        <FinanceCfdiTab
          fiscalConfig={fiscalConfig}
          orgHint={data.organizationFiscalHint}
          locationPostalCode={data.activeLocation.postalCode}
          timeZone={data.activeLocation.timezone}
          serverNowIso={data.serverNowIso}
          eligibleGlobalOrders={eligibleGlobalOrders}
          cfdis={cfdis}
          onFiscalConfigSaved={handleFiscalConfigSaved}
          onGlobalStamped={handleGlobalStamped}
          onCfdiCancelled={handleCfdiCancelled}
        />
      ) : null}

      {activeTab === "ledger" ? (
        <FinanceAccountingTab
          moves={moves}
          accounts={overview.accounts}
          timeZone={data.activeLocation.timezone}
        />
      ) : null}

      <ExpenseFormSheet
        open={expenseSheetOpen}
        onOpenChange={setExpenseSheetOpen}
        timeZone={data.activeLocation.timezone}
        employees={data.employees}
        onCreated={handleExpenseCreated}
      />
    </GlassPanel>
  );
}
