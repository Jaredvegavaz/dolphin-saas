"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  FileCheck2,
  Plus,
  Download,
  Receipt,
} from "lucide-react";
import { formatCurrency, formatNumber } from "@dolphin/i18n";
import {
  Badge,
  Button,
  GlassPanel,
  PillBar,
  toast,
  type PillBarItem,
} from "@dolphin/ui";
import { getFinanceOverviewAction } from "@/actions/finance-queries";
import { isCfdiAvailable } from "@/lib/cfdi-availability";
import { esMxMessages } from "@/lib/i18n";
import type { FinanceDateRangeKey } from "@/schemas/finance";
import { ExpenseFormSheet } from "./ExpenseFormSheet";
import { FinanceCfdiTab } from "./FinanceCfdiTab";
import { FinanceExpensesTab } from "./FinanceExpensesTab";
import { FinanceLedgerTab } from "./FinanceLedgerTab";
import { FinanceSummaryTab } from "./FinanceSummaryTab";
import { SalesReportSheet } from "./SalesReportSheet";
import type {
  AccountMoveDto,
  CfdiDocumentDto,
  ExpenseClaimDto,
  FinanceTabKey,
  FinanceWorkspaceData,
  FiscalConfigDto,
} from "./types";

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
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [salesReportOpen, setSalesReportOpen] = useState(false);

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

  const stampedCfdiCount = cfdis.filter((c) => c.status === "STAMPED").length;

  const tabItems: PillBarItem[] = [
    {
      id: "summary",
      label: "Resumen",
      icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "ledger",
      label: "Pólizas SAT",
      count: moves.length,
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "expenses",
      label: "Gastos",
      count: expenses.length,
      icon: <Receipt className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "cfdi",
      label: "Facturación CFDI 4.0",
      ...(isCfdiAvailable() ? { count: stampedCfdiCount } : {}),
      icon: <FileCheck2 className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.finance.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {esMxMessages.finance.subtitle} ·{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {data.activeLocation.name}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={overview.pnl.netProfitCents >= 0 ? "available" : "danger"}
              size="md"
              dot
            >
              <span className="tabular-nums">
                Utilidad: {formatCurrency(overview.pnl.netProfitCents)}
              </span>
            </Badge>
            <Badge
              variant={pendingShifts.length > 0 ? "warning" : "neutral"}
              size="md"
            >
              <span className="tabular-nums">
                {formatNumber(pendingShifts.length)} cortes por contabilizar
              </span>
            </Badge>
            {isCfdiAvailable() ? (
              <Badge variant="occupied" size="md">
                <span className="tabular-nums">
                  {formatNumber(eligibleGlobalOrders.length)} ventas por incluir en factura global
                </span>
              </Badge>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setExpenseSheetOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {esMxMessages.finance.expenses.newExpense}
            </Button>
            <Button
              variant="glass"
              size="sm"
              onClick={() => setSalesReportOpen(true)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {esMxMessages.finance.salesReport.title}
            </Button>
          </div>
        </div>

        <PillBar
          items={tabItems}
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as FinanceTabKey)}
          ariaLabel="Secciones de Finanzas y CFDI 4.0"
        />

        {activeTab === "summary" ? (
          <FinanceSummaryTab
            overview={overview}
            pendingShiftsCount={pendingShifts.length}
            loadingRange={loadingRange}
            onSelectRange={refreshOverview}
            onGoToLedger={() => setActiveTab("ledger")}
          />
        ) : null}

        {activeTab === "ledger" ? (
          <FinanceLedgerTab
            moves={moves}
            pendingShifts={pendingShifts}
            timeZone={data.activeLocation.timezone}
            onShiftPosted={handleShiftPosted}
          />
        ) : null}

        {activeTab === "expenses" ? (
          <FinanceExpensesTab
            expenses={expenses}
            timeZone={data.activeLocation.timezone}
            onOpenNewExpense={() => setExpenseSheetOpen(true)}
          />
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
      </GlassPanel>

      <ExpenseFormSheet
        open={expenseSheetOpen}
        onOpenChange={setExpenseSheetOpen}
        timeZone={data.activeLocation.timezone}
        employees={data.employees}
        onCreated={handleExpenseCreated}
      />

      <SalesReportSheet
        open={salesReportOpen}
        onOpenChange={setSalesReportOpen}
        timeZone={data.activeLocation.timezone}
      />
    </div>
  );
}
