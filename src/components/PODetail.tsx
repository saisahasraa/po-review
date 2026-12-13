import type { Dispatch } from "react";
import { compareToQuote, describeDifference, isLowConfidenceScan } from "@/logic/compare";
import { QUOTE } from "@/logic/fixtures";
import { formatConfidence, formatINR } from "@/logic/format";
import { LIVE_RULE, recommendationLabel } from "@/logic/rules";
import { formatChange, type PORecord } from "@/logic/versions";
import { DraftFollowUp } from "./DraftFollowUp";
import { AlertIcon, CheckIcon, DocIcon, LockIcon, ScanIcon } from "./icons";
import type { Action, Banner } from "./state";

export function PODetail({
  record,
  viewedVersion,
  banner,
  dispatch,
}: {
  record: PORecord;
  viewedVersion: number;
  banner: Banner | null;
  dispatch: Dispatch<Action>;
}) {
  const po = record.versions[viewedVersion];
  const isCurrent = viewedVersion === record.currentVersion;
  const result = LIVE_RULE.evaluate(po, QUOTE);
  const mismatched = new Set(compareToQuote(po, QUOTE).map((m) => m.field));
  const decided = isCurrent && record.status !== "in_review";
  const lowConf = isLowConfidenceScan(po);
  const versions = Object.values(record.versions).sort((a, b) => a.version - b.version);

  const rows = [
    { key: "sku" as const, label: "SKU", po: po.sku, quote: QUOTE.sku, show: (v: string | number) => String(v) },
    { key: "quantity" as const, label: "Quantity", po: po.quantity, quote: QUOTE.quantity, show: (v: string | number) => `${v} units` },
    { key: "unitPrice" as const, label: "Unit price", po: po.unitPrice, quote: QUOTE.unitPrice, show: (v: string | number) => formatINR(Number(v)) },
  ];

  return (
    <div className="panel detail">
      {/* Header */}
      <div className="d-head">
        <div className="d-title">
          <h1>{po.poId}</h1>
          <span className={`vtag ${isCurrent ? "current" : "stale"}`} data-testid="viewed-version">
            Version {viewedVersion}
            <em>{isCurrent ? "current" : "outdated"}</em>
          </span>
          {decided && (
            <span className={`state-tag ${record.status}`}>
              {record.status === "approved" ? "Approved" : "Rejected"} v{record.decidedVersion}
            </span>
          )}
        </div>
        <div className="d-meta">
          <span className="meta-chip">
            {po.source === "scan" ? <ScanIcon size={14} /> : <DocIcon size={14} />}
            {po.source === "scan" ? "Scanned document" : "Digital order"}
          </span>
          <span className={`meta-chip conf ${lowConf ? "low" : ""}`} title="Price extraction confidence">
            Price confidence
            <span className="meter">
              <span style={{ width: `${po.priceConfidence * 100}%` }} />
            </span>
            <strong>{formatConfidence(po.priceConfidence)}</strong>
          </span>
          {versions.length > 1 && (
            <span className="vswitch">
              {versions.map((v) => (
                <button
                  key={v.version}
                  className={v.version === viewedVersion ? "on" : ""}
                  onClick={() => dispatch({ type: "openVersion", poId: v.poId, version: v.version })}
                >
                  v{v.version}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>

      {!isCurrent && !banner && (
        <div className="alert warn">
          <AlertIcon size={18} />
          <div className="alert-body">
            <strong>A newer version arrived while you were reviewing.</strong> You are looking at v{viewedVersion}; v
            {record.currentVersion} is current.
          </div>
          <button className="btn sm" onClick={() => dispatch({ type: "openVersion", poId: po.poId, version: record.currentVersion })}>
            Open v{record.currentVersion}
          </button>
        </div>
      )}
      {record.reopenedFrom && isCurrent && (
        <div className="alert warn">
          <AlertIcon size={18} />
          <div className="alert-body">
            v{record.reopenedFrom.version} was {record.reopenedFrom.decision}, but v{record.currentVersion} arrived afterwards.
            It needs a fresh decision.
          </div>
        </div>
      )}

      {/* Recommendation */}
      <div className={`rec ${result.eligible ? "ok" : "warn"}`} data-testid="recommendation">
        <div className="rec-icon">{result.eligible ? <CheckIcon size={20} /> : <AlertIcon size={20} />}</div>
        <div>
          <div className="rec-label">{recommendationLabel(result)}</div>
          <div className="rec-reason">{result.reasons.join(" · ")}</div>
        </div>
        <div className="rec-rule">{LIVE_RULE.name}</div>
      </div>

      {/* Comparison */}
      <div className="cmp">
        <div className="cmp-row cmp-headrow">
          <span>Field</span>
          <span>Purchase order · v{viewedVersion}</span>
          <span>Approved quote</span>
          <span>Difference</span>
        </div>
        {rows.map((r) => {
          const bad = mismatched.has(r.key);
          return (
            <div key={r.key} className={`cmp-row ${bad ? "bad" : ""}`}>
              <span className="cmp-label">{r.label}</span>
              <span className="cmp-val">{r.show(r.po)}</span>
              <span className="cmp-val quote">{r.show(r.quote)}</span>
              <span className="cmp-diff">
                {bad ? (
                  describeDifference(r.key, r.po, r.quote)
                ) : (
                  <span className="match">
                    <CheckIcon size={14} /> Match
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {/* Blocked / result banner */}
      {banner && (
        <div className={`alert ${banner.tone === "error" ? "danger" : banner.tone}`} role="alert" data-testid="banner">
          {banner.tone === "error" ? <LockIcon size={18} /> : banner.tone === "success" ? <CheckIcon size={18} /> : <AlertIcon size={18} />}
          <div className="alert-body">
            <strong>{banner.title}</strong>
            {banner.changes && banner.changes.length > 0 && (
              <div className="diff-line">
                What changed:
                {banner.changes.map((c) => (
                  <span key={c.field} className="diff-chip">
                    {formatChange(c)}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="alert-actions">
            {banner.openVersion && (
              <button className="btn sm primary" onClick={() => dispatch({ type: "openVersion", ...banner.openVersion! })}>
                Open v{banner.openVersion.version}
              </button>
            )}
            <button className="icon-btn" aria-label="Dismiss" onClick={() => dispatch({ type: "dismissBanner" })}>
              ×
            </button>
          </div>
        </div>
      )}

      {/* Decision bar */}
      <div className="decision">
        <div className="decision-text">
          {decided ? (
            <>This PO is {record.status}. A new version from the buyer will re-open it.</>
          ) : (
            <>
              Your decision applies to <strong>v{viewedVersion}</strong>
              {!isCurrent && <span className="stale-note"> (outdated)</span>}.
            </>
          )}
        </div>
        <div className="decision-btns">
          <button className="btn danger" disabled={decided} onClick={() => dispatch({ type: "decide", decision: "rejected" })}>
            Reject v{viewedVersion}
          </button>
          <button className="btn approve" disabled={decided} onClick={() => dispatch({ type: "decide", decision: "approved" })}>
            <CheckIcon size={16} /> Approve v{viewedVersion}
          </button>
        </div>
      </div>

      {!result.eligible && <DraftFollowUp key={`${po.poId}-v${po.version}`} po={po} />}
    </div>
  );
}
