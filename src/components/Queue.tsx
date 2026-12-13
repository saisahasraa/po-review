import { useState } from "react";
import { QUOTE } from "@/logic/fixtures";
import { formatINR } from "@/logic/format";
import { LIVE_RULE } from "@/logic/rules";
import { currentVersionOf, type POStore } from "@/logic/versions";
import { CheckIcon, XIcon } from "./icons";

type Filter = "all" | "review" | "eligible" | "decided";

export function Queue({
  store,
  selectedId,
  onSelect,
}: {
  store: POStore;
  selectedId: string | null;
  onSelect: (poId: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const rows = store.order.map((id) => {
    const rec = store.records[id];
    const po = currentVersionOf(rec);
    return { id, rec, po, eligible: LIVE_RULE.evaluate(po, QUOTE).eligible };
  });
  const count = {
    all: rows.length,
    review: rows.filter((r) => !r.eligible && r.rec.status === "in_review").length,
    eligible: rows.filter((r) => r.eligible && r.rec.status === "in_review").length,
    decided: rows.filter((r) => r.rec.status !== "in_review").length,
  };
  const visible = rows.filter((r) =>
    filter === "all"
      ? true
      : filter === "decided"
        ? r.rec.status !== "in_review"
        : r.rec.status === "in_review" && (filter === "eligible" ? r.eligible : !r.eligible),
  );
  const tabs: [Filter, string][] = [
    ["all", "All"],
    ["review", "Review"],
    ["eligible", "Auto-clear"],
    ["decided", "Done"],
  ];

  return (
    <aside className="panel queue-panel">
      <div className="panel-head">
        <h2>Queue</h2>
        <span className="count">{count.all}</span>
      </div>
      <div className="seg">
        {tabs.map(([k, label]) => (
          <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
            {label} <span>{count[k]}</span>
          </button>
        ))}
      </div>
      <ul className="qlist">
        {visible.map(({ id, rec, po, eligible }) => (
          <li key={id}>
            <button
              className={`qrow ${selectedId === id ? "selected" : ""}`}
              onClick={() => onSelect(id)}
              data-testid={`queue-${id}`}
            >
              <div className="qrow-top">
                <span className="qid">{id}</span>
                <span className="ver">v{rec.currentVersion}</span>
                {rec.status === "approved" && (
                  <span className="decided ok" title="Approved">
                    <CheckIcon size={12} /> Approved
                  </span>
                )}
                {rec.status === "rejected" && (
                  <span className="decided bad" title="Rejected">
                    <XIcon size={12} /> Rejected
                  </span>
                )}
                <span className={`pill ${eligible ? "pill-ok" : "pill-warn"}`}>{eligible ? "Auto-clear" : "Review"}</span>
              </div>
              <div className="qrow-sub">
                <span className={`src ${po.source}`}>{po.source === "scan" ? "Scan" : "Digital"}</span>
                <span>{po.sku}</span>
                <span>× {po.quantity}</span>
                <span>{formatINR(po.unitPrice)}</span>
              </div>
            </button>
          </li>
        ))}
        {visible.length === 0 && <li className="qempty">Nothing here.</li>}
      </ul>
    </aside>
  );
}
