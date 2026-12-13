import type { ClearanceRule } from "./rules";
import type { POVersion, Quote, VerifiedOutcome } from "./types";

export interface Counts {
  total: number;
  autoClears: number;
  /** Auto-cleared but the verified outcome was "review". */
  incorrectClears: number;
}

export interface PODecision {
  poId: string;
  source: POVersion["source"];
  eligible: boolean;
  outcome: VerifiedOutcome;
  incorrect: boolean;
}

export interface RuleScore {
  rule: ClearanceRule;
  overall: Counts;
  scans: Counts;
  decisions: PODecision[];
}

export interface Ratio {
  numerator: number;
  denominator: number;
  /** null when the denominator is zero */
  value: number | null;
  /** e.g. "4/8 (50%)" or "N/A" */
  text: string;
}

export function ratio(numerator: number, denominator: number): Ratio {
  if (denominator === 0) return { numerator, denominator, value: null, text: "N/A" };
  const value = numerator / denominator;
  return { numerator, denominator, value, text: `${numerator}/${denominator} (${Math.round(value * 100)}%)` };
}

function tally(decisions: PODecision[]): Counts {
  return {
    total: decisions.length,
    autoClears: decisions.filter((d) => d.eligible).length,
    incorrectClears: decisions.filter((d) => d.incorrect).length,
  };
}

/**
 * Scores a rule. The rule is run first, on PO fields only; the answer key is
 * consulted afterwards, purely to label each decision correct/incorrect.
 */
export function scoreRule(
  rule: ClearanceRule,
  pos: POVersion[],
  quote: Quote,
  outcomes: Record<string, VerifiedOutcome>,
): RuleScore {
  const decisions: PODecision[] = pos.map((po) => {
    const { eligible } = rule.evaluate(po, quote);
    const outcome = outcomes[po.poId];
    if (!outcome) throw new Error(`No verified outcome for ${po.poId}`);
    return { poId: po.poId, source: po.source, eligible, outcome, incorrect: eligible && outcome === "review" };
  });
  return {
    rule,
    overall: tally(decisions),
    scans: tally(decisions.filter((d) => d.source === "scan")),
    decisions,
  };
}

export function automationRate(c: Counts): Ratio {
  return ratio(c.autoClears, c.total);
}

export function errorRate(c: Counts): Ratio {
  return ratio(c.incorrectClears, c.autoClears);
}
