"use client";

import { useState } from "react";
import { preSendCheck } from "@/logic/followup";
import type { POVersion } from "@/logic/types";
import { AlertIcon, SparkIcon } from "./icons";

type Phase = "idle" | "loading" | "ready" | "unavailable";

export function DraftFollowUp({ po }: { po: POVersion }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [note, setNote] = useState("");
  const [checkFirst, setCheckFirst] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);

  async function draft() {
    setPhase("loading");
    setCopied(false);
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ po, simulateFailure }),
      });
      const data = (await res.json().catch(() => ({}))) as { draft?: string; checkFirst?: string | null };
      if (!res.ok || !data.draft) throw new Error();
      setNote(data.draft);
      setCheckFirst(data.checkFirst ?? null);
      setPhase("ready");
    } catch {
      // Failure stays inside this panel; the rest of the review keeps working.
      setPhase("unavailable");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(note);
      setCopied(true);
    } catch {
      /* clipboard blocked: the text is still editable and selectable */
    }
  }

  return (
    <div className="draft">
      <div className="draft-head">
        <div className="draft-title">
          <SparkIcon size={16} /> Message to buyer
          <span className="tag">AI draft</span>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={simulateFailure} onChange={(e) => setSimulateFailure(e.target.checked)} />
          Simulate LLM failure
        </label>
      </div>

      {phase === "idle" && (
        <p className="hint">
          Draft an email to the buyer that lists each difference from the quote and asks for exactly what we need to proceed.
          {preSendCheck(po) && " Because this PO is a scan, you'll also get a check to do before sending."}
        </p>
      )}

      {phase === "loading" && (
        <div className="skeleton">
          <span />
          <span />
          <span />
        </div>
      )}

      {phase === "unavailable" && (
        <div className="alert danger slim" role="status" data-testid="draft-unavailable">
          <AlertIcon size={16} />
          <div className="alert-body">
            <strong>Draft unavailable.</strong> The review still works: you can approve or reject, or try again.
          </div>
        </div>
      )}

      {phase === "ready" && (
        <>
          {checkFirst && (
            <div className="alert warn slim" role="note" data-testid="check-first">
              <AlertIcon size={16} />
              <div className="alert-body">
                <strong>Before you send:</strong> {checkFirst}
              </div>
            </div>
          )}
          <textarea
            className="note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setCopied(false);
            }}
            rows={13}
            aria-label="Message to buyer (editable)"
          />
          <div className="hint">
            Drafted for {po.poId} v{po.version}. Review and edit before sending.
          </div>
        </>
      )}

      <div className="draft-actions">
        <button className="btn" onClick={draft} disabled={phase === "loading"}>
          <SparkIcon size={14} />
          {phase === "loading" ? "Drafting…" : phase === "idle" ? "Draft follow-up" : "Redraft"}
        </button>
        {phase === "ready" && (
          <button className="btn ghost" onClick={copy}>
            {copied ? "Copied" : "Copy message"}
          </button>
        )}
      </div>
    </div>
  );
}
