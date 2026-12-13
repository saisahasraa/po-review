export type Source = "digital" | "scan";

export interface Quote {
  id: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  currency: string;
}

/** One immutable delivered version of a purchase order (one line item). */
export interface POVersion {
  poId: string;
  version: number;
  source: Source;
  sku: string;
  quantity: number;
  unitPrice: number;
  /** Extraction confidence for the unit price, 0–1. */
  priceConfidence: number;
}

/** Answer key from human verification. Only evaluation.ts may use this. */
export type VerifiedOutcome = "clear" | "review";
