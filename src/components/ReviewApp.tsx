"use client";

import { useReducer } from "react";
import { QUOTE } from "@/logic/fixtures";
import { formatINR } from "@/logic/format";
import { LIVE_RULE } from "@/logic/rules";
import { DemoControls } from "./DemoControls";
import { InboxIcon } from "./icons";
import { PODetail } from "./PODetail";
import { Queue } from "./Queue";
import { RuleComparison } from "./RuleComparison";
import { initialState, reducer } from "./state";
import { ThemeToggle } from "./ThemeToggle";

export default function ReviewApp() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const record = state.selectedId ? state.store.records[state.selectedId] : null;

  return (
    <div className="shell">
      <header className="appbar">
        <div className="brand">
          <div className="logo">PO</div>
          <div>
            <div className="brand-title">Order Review</div>
            <div className="brand-sub">Purchase orders checked against the approved quote</div>
          </div>
        </div>
        <div className="appbar-meta">
          <div className="meta-block">
            <span className="meta-label">Approved quote · {QUOTE.id}</span>
            <span className="meta-value">
              {QUOTE.sku} <span className="dot-sep">•</span> {QUOTE.quantity} units <span className="dot-sep">•</span>{" "}
              {formatINR(QUOTE.unitPrice)}/unit
            </span>
          </div>
          <div className="meta-block live" title={LIVE_RULE.description}>
            <span className="meta-label">
              <span className="pulse" /> Live rule
            </span>
            <span className="meta-value">Exact match + digital source</span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="workspace">
        <Queue store={state.store} selectedId={state.selectedId} onSelect={(poId) => dispatch({ type: "select", poId })} />

        <section className="detail-col">
          {record && state.viewedVersion != null ? (
            <PODetail record={record} viewedVersion={state.viewedVersion} banner={state.banner} dispatch={dispatch} />
          ) : (
            <div className="panel empty-state">
              <InboxIcon size={36} />
              <h3>Select a purchase order</h3>
              <p>Pick a PO from the queue to compare it with the approved quote and make a decision.</p>
            </div>
          )}
        </section>

        <DemoControls dispatch={dispatch} log={state.log} store={state.store} />
      </main>

      <RuleComparison />
      <footer className="foot">Review state is kept in this browser session. Reload to start over.</footer>
    </div>
  );
}
