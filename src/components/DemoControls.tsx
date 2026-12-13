import type { Dispatch } from "react";
import { PO009_V1, PO009_V2 } from "@/logic/fixtures";
import type { POStore } from "@/logic/versions";
import type { Action, LogEntry } from "./state";

export function DemoControls({ dispatch, log, store }: { dispatch: Dispatch<Action>; log: LogEntry[]; store: POStore }) {
  const po9 = store.records["PO-009"];
  return (
    <aside className="rail">
      <div className="panel">
        <div className="panel-head">
          <h2>Buyer messages</h2>
          <span className="tag">Simulator</span>
        </div>
        <p className="hint">
          Send PO-009 messages while a review is open. PO-009 is now at{" "}
          <strong>v{po9?.currentVersion ?? "–"}</strong>.
        </p>
        <div className="sim">
          <button className="sim-btn" onClick={() => dispatch({ type: "deliver", msg: PO009_V2, label: "Delivered" })}>
            <span className="sim-title">Deliver v2</span>
            <span className="sim-sub">Buyer correction · qty 10 → 12</span>
          </button>
          <button className="sim-btn" onClick={() => dispatch({ type: "deliver", msg: PO009_V1, label: "Replayed" })}>
            <span className="sim-title">Replay v1</span>
            <span className="sim-sub">Duplicate / late message</span>
          </button>
        </div>
        <button className="btn-text" onClick={() => dispatch({ type: "reset" })}>
          Reset demo
        </button>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Activity</h2>
        </div>
        <ol className="feed">
          {log.map((e) => (
            <li key={e.id} className={`feed-${e.tone}`}>
              <span className="feed-dot" />
              <span>{e.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
