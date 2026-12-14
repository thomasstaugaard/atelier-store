import { createHash } from "node:crypto";
import { currency } from "./product";

export type QuoteLine = {
  id: string;
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
};

export function quoteKey(lines: QuoteLine[]) {
  const values = lines.map(l => [l.id, l.productId, l.quantity, l.unitPriceCents, l.name])
    .sort(([a], [b]) => String(a).localeCompare(String(b)));
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}

export function exactPrice(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export type PaymentEvidence = {
  id: string;
  livemode: boolean;
  status: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
};
