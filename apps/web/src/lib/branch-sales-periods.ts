export const BRANCH_SALES_PERIODS = ["day", "week", "month"] as const;
export type BranchSalesPeriod = (typeof BRANCH_SALES_PERIODS)[number];

export interface BranchSales {
  id: string;
  name: string;
  isOpen: boolean;
  /** Sales without tips: today, last 7 days, and since the first of the month. */
  cents: Record<BranchSalesPeriod, number>;
}
