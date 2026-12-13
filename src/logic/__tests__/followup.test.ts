import { describe, expect, it } from "vitest";
import { describeDifference } from "../compare";
import { QUOTE, SCORED_POS } from "../fixtures";
import { buildFollowUpPrompt, preSendCheck, tidyDraft } from "../followup";

const po = (id: string) => SCORED_POS.find((p) => p.poId === id)!;

describe("follow-up to the buyer", () => {
  it("tells the operator to check the original first for a low-confidence scan (PO-008)", () => {
    const check = preSendCheck(po("PO-008"));
    expect(check).toMatch(/^Check the original scanned PO first/);
    expect(check).toContain("0.61");
  });

  it("keeps the scan check out of the buyer prompt", () => {
    const p = buildFollowUpPrompt(po("PO-008"), QUOTE);
    expect(p).toContain("Do not mention scanning, OCR or confidence scores");
    expect(p).not.toContain("0.61");
  });

  it("has no pre-send check for a digital PO", () => {
    expect(preSendCheck(po("PO-002"))).toBeNull();
  });

  it("asks the buyer something specific for each mismatch", () => {
    const price = buildFollowUpPrompt(po("PO-002"), QUOTE);
    expect(price).toContain("Price ₹1,350 ≠ quote ₹1,300");
    expect(price).toContain("revised PO at ₹1,300");

    const qty = buildFollowUpPrompt(po("PO-003"), QUOTE);
    expect(qty).toContain("updated quote for 12 units");

    const sku = buildFollowUpPrompt(po("PO-004"), QUOTE);
    expect(sku).toContain("the PO lists B200");
  });

  it("asks for confirmation when a scan matches the quote", () => {
    expect(buildFollowUpPrompt(po("PO-005"), QUOTE)).toContain("ask them to confirm by reply");
  });

  it("strips markdown emphasis from model output", () => {
    expect(tidyDraft("**Subject:** PO-002\n\n\n\nHello,")).toBe("Subject: PO-002\n\nHello,");
  });
});

describe("describeDifference", () => {
  it("describes qty and price deltas", () => {
    expect(describeDifference("quantity", 12, 10)).toBe("+2 units");
    expect(describeDifference("unitPrice", 1800, 1300)).toBe("+₹500 (+38.5%)");
    expect(describeDifference("sku", "A100", "A100")).toBeNull();
  });
});
