import type { ReceiptRoute } from "@/actions/pos-printing-helpers";
import type { CheckoutPaymentEntryInput } from "@/schemas/pos";

/** What the register shows once an account is paid. */
export interface SettledSale {
  receiptText: string | null;
  receiptRoute: ReceiptRoute | null;
  totalCents: number;
  changeCents: number;
}

/** What is being charged: an account of the server, or one that only lives on this device. */
export interface CheckoutAccount {
  orderId: string | null;
  title: string;
  pendingCents: number;
}

export interface DeviceCharge {
  payments: CheckoutPaymentEntryInput[];
  billCents: number;
  totalCents: number;
  changeCents: number;
}
