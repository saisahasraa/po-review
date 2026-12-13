import { formatINR } from "./format";
import type { POVersion, Quote } from "./types";

export type CompareField = "sku" | "quantity" | "unitPrice";

export interface FieldMismatch {
  field: CompareField;
  label: string;
  po: string | number;
  quote: string | number;
  /** Human-readable, e.g. "Price ₹1,350 ≠ quote ₹1,300" */
  message: string;
}

const LABELS: Record<CompareField, string> = { sku: "SKU", quantity: "Qty", unitPrice: "Price" };

function show(field: CompareField, v: string | number): string {
  return field === "unitPrice" ? formatINR(Number(v)) : String(v);
}

/** Compares the three quoted fields. Only reads PO fields and the quote. */
export function compareToQuote(po: POVersion, quote: Quote): FieldMismatch[] {
  const pairs: [CompareField, string | number, string | number][] = [
    ["sku", po.sku, quote.sku],
    ["quantity", po.quantity, quote.quantity],
    ["unitPrice", po.unitPrice, quote.unitPrice],
  ];
  return pairs
    .filter(([, a, b]) => a !== b)
    .map(([field, a, b]) => ({
      field,
      label: LABELS[field],
      po: a,
      quote: b,
      message: `${LABELS[field]} ${show(field, a)} ≠ quote ${show(field, b)}`,
    }));
}

/** Below this, a scanned price is flagged as "low confidence" in notes. Not used to auto-clear. */
export const LOW_CONFIDENCE_THRESHOLD = 0.9;

export function isLowConfidenceScan(po: POVersion): boolean {
  return po.source === "scan" && po.priceConfidence < LOW_CONFIDENCE_THRESHOLD;
}

/** Short description of how a PO field differs from the quote, e.g. "+2 units" or "+₹500 (+38.5%)". */
export function describeDifference(field: CompareField, po: string | number, quote: string | number): string | null {
  if (po === quote) return null;
  if (field === "sku") return `Different SKU`;
  const d = Number(po) - Number(quote);
  const sign = d > 0 ? "+" : "−";
  if (field === "quantity") return `${sign}${Math.abs(d)} unit${Math.abs(d) === 1 ? "" : "s"}`;
  const pct = ((d / Number(quote)) * 100).toFixed(1);
  return `${sign}${formatINR(Math.abs(d))} (${sign}${Math.abs(Number(pct))}%)`;
}
