import { NextResponse } from "next/server";
import { QUOTE } from "@/logic/fixtures";
import { buildFollowUpPrompt, preSendCheck, tidyDraft } from "@/logic/followup";
import { LIVE_RULE } from "@/logic/rules";
import type { POVersion } from "@/logic/types";
import { generateText, LLMError } from "@/server/gemini";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

function parsePO(body: unknown): POVersion | null {
  const po = (body as { po?: Partial<POVersion> } | null)?.po;
  if (!po || typeof po !== "object") return null;
  const ok =
    typeof po.poId === "string" && po.poId.length <= 32 &&
    Number.isInteger(po.version) &&
    (po.source === "digital" || po.source === "scan") &&
    typeof po.sku === "string" && po.sku.length <= 32 &&
    Number.isFinite(po.quantity) &&
    Number.isFinite(po.unitPrice) &&
    typeof po.priceConfidence === "number" && po.priceConfidence >= 0 && po.priceConfidence <= 1;
  return ok ? (po as POVersion) : null;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const po = parsePO(body);
  if (!po) return NextResponse.json({ error: "Invalid PO fields" }, { status: 400 });

  // The quote is the server's own copy, not whatever the browser sent.
  if (LIVE_RULE.evaluate(po, QUOTE).eligible) {
    return NextResponse.json({ error: "Follow-up drafts are only for POs that need review" }, { status: 400 });
  }

  // Lets reviewers exercise the failure path on the deployed app.
  if ((body as { simulateFailure?: boolean }).simulateFailure === true) {
    return NextResponse.json({ error: "Draft unavailable (simulated failure)" }, { status: 503 });
  }

  try {
    const draft = tidyDraft(await generateText(buildFollowUpPrompt(po, QUOTE)));
    // checkFirst is written by code, not the model, and is never part of the buyer message.
    return NextResponse.json({ draft, checkFirst: preSendCheck(po), poId: po.poId, version: po.version });
  } catch (err) {
    console.error("[draft] LLM failure:", err instanceof LLMError ? err.message : err);
    return NextResponse.json({ error: "Draft unavailable" }, { status: 502 });
  }
}
