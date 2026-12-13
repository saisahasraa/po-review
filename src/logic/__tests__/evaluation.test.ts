import { describe, expect, it } from "vitest";
import { VERIFIED_OUTCOMES } from "../answerKey";
import { automationRate, errorRate, ratio, scoreRule } from "../evaluation";
import { QUOTE, SCORED_POS } from "../fixtures";
import { exactMatchConfidenceRule, exactMatchDigitalRule, exactMatchRule } from "../rules";

const score = (r: Parameters<typeof scoreRule>[0]) => scoreRule(r, SCORED_POS, QUOTE, VERIFIED_OUTCOMES);
const cleared = (r: Parameters<typeof scoreRule>[0]) =>
  score(r).decisions.filter((d) => d.eligible).map((d) => d.poId);

describe("ratio", () => {
  it("returns N/A for a zero denominator", () => {
    expect(ratio(0, 0)).toMatchObject({ text: "N/A", value: null });
  });
  it("formats a fraction with percent", () => {
    expect(ratio(1, 4).text).toBe("1/4 (25%)");
  });
});

describe("Rule 1 · exact match", () => {
  const s = score(exactMatchRule);
  it("clears 001, 005, 006, 007", () => expect(cleared(exactMatchRule)).toEqual(["PO-001", "PO-005", "PO-006", "PO-007"]));
  it("overall 4/8 automation, 1/4 incorrect (PO-006)", () => {
    expect(automationRate(s.overall).text).toBe("4/8 (50%)");
    expect(errorRate(s.overall).text).toBe("1/4 (25%)");
    expect(s.decisions.filter((d) => d.incorrect).map((d) => d.poId)).toEqual(["PO-006"]);
  });
  it("scans 3/4 automation, 1/3 incorrect", () => {
    expect(automationRate(s.scans).text).toBe("3/4 (75%)");
    expect(errorRate(s.scans).text).toBe("1/3 (33%)");
  });
});

describe("Rule 2 · exact match + digital", () => {
  const s = score(exactMatchDigitalRule);
  it("clears only PO-001", () => expect(cleared(exactMatchDigitalRule)).toEqual(["PO-001"]));
  it("overall 1/8 automation, 0/1 incorrect", () => {
    expect(automationRate(s.overall).text).toBe("1/8 (13%)");
    expect(errorRate(s.overall).text).toBe("0/1 (0%)");
  });
  it("scans 0/4 automation, incorrect is N/A", () => {
    expect(automationRate(s.scans).text).toBe("0/4 (0%)");
    expect(errorRate(s.scans).text).toBe("N/A");
  });
});

describe("Rejected alternative · confidence ≥ 0.9", () => {
  const s = score(exactMatchConfidenceRule);
  it("still clears PO-006 and drops the correct PO-007", () => {
    expect(cleared(exactMatchConfidenceRule)).toEqual(["PO-001", "PO-005", "PO-006"]);
    expect(errorRate(s.overall).text).toBe("1/3 (33%)");
    expect(errorRate(s.scans).text).toBe("1/2 (50%)");
  });
});

describe("rules never see the answer key", () => {
  it("gives identical results whatever the verified outcomes say", () => {
    const flipped = Object.fromEntries(
      Object.entries(VERIFIED_OUTCOMES).map(([k, v]) => [k, v === "clear" ? "review" : "clear"]),
    ) as typeof VERIFIED_OUTCOMES;
    for (const rule of [exactMatchRule, exactMatchDigitalRule]) {
      const a = scoreRule(rule, SCORED_POS, QUOTE, VERIFIED_OUTCOMES).decisions.map((d) => d.eligible);
      const b = scoreRule(rule, SCORED_POS, QUOTE, flipped).decisions.map((d) => d.eligible);
      expect(a).toEqual(b);
    }
  });
});
