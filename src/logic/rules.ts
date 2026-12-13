import { compareToQuote } from "./compare";
import type { POVersion, Quote } from "./types";

export interface RuleResult {
  eligible: boolean;
  /** Why. Always at least one entry. */
  reasons: string[];
}

export interface ClearanceRule {
  id: string;
  name: string;
  description: string;
  /**
   * A rule sees only the delivered PO fields and the quote.
   * It never receives the verified outcome (that lives in data/verified-outcomes.json
   * and is only read by evaluation.ts for scoring).
   */
  evaluate(po: POVersion, quote: Quote): RuleResult;
}

export const RECOMMENDATION = {
  eligible: "Eligible for auto-clear",
  review: "Needs review",
} as const;

export function recommendationLabel(r: RuleResult): string {
  return r.eligible ? RECOMMENDATION.eligible : RECOMMENDATION.review;
}

/** Rule 1: SKU, quantity and unit price all exactly match the quote. */
export const exactMatchRule: ClearanceRule = {
  id: "exact-match",
  name: "Rule 1 · Exact match",
  description: "SKU, quantity and unit price all match the quote exactly.",
  evaluate(po, quote) {
    const mismatches = compareToQuote(po, quote);
    if (mismatches.length > 0) return { eligible: false, reasons: mismatches.map((m) => m.message) };
    return { eligible: true, reasons: ["SKU, qty and price match the quote"] };
  },
};

/**
 * Rule 2: exact match AND the PO arrived digitally.
 * Scanned prices come from extraction, and extraction can be wrong even at high
 * reported confidence (PO-006: read ₹1,300 at 0.98, real price ₹1,800), so a scan
 * is never trusted to clear without a human looking at the original.
 */
export const exactMatchDigitalRule: ClearanceRule = {
  id: "exact-match-digital",
  name: "Rule 2 · Exact match + digital source",
  description: "Rule 1, and the PO must be digital. Scanned POs always go to a human.",
  evaluate(po, quote) {
    const base = exactMatchRule.evaluate(po, quote);
    if (!base.eligible) return base;
    if (po.source !== "digital") {
      return {
        eligible: false,
        reasons: ["Scanned PO: extracted price must be checked against the original"],
      };
    }
    return { eligible: true, reasons: ["SKU, qty and price match the quote; digital source"] };
  },
};

/**
 * Considered and rejected: exact match + price confidence ≥ 0.9.
 * Kept so the UI can show why it was rejected (it still clears PO-006 and drops PO-007).
 */
export const exactMatchConfidenceRule: ClearanceRule = {
  id: "exact-match-confidence",
  name: "Alternative · Exact match + confidence ≥ 0.9",
  description: "Rule 1, and price confidence must be at least 0.9.",
  evaluate(po, quote) {
    const base = exactMatchRule.evaluate(po, quote);
    if (!base.eligible) return base;
    if (po.priceConfidence < 0.9) {
      return { eligible: false, reasons: [`Price confidence ${po.priceConfidence.toFixed(2)} < 0.90`] };
    }
    return { eligible: true, reasons: ["SKU, qty and price match the quote; confidence ≥ 0.90"] };
  },
};

export const COMPARED_RULES: ClearanceRule[] = [exactMatchRule, exactMatchDigitalRule];
export const REJECTED_ALTERNATIVES: ClearanceRule[] = [exactMatchConfidenceRule];

/** The rule that drives recommendations in the live queue. */
export const LIVE_RULE: ClearanceRule = exactMatchDigitalRule;
