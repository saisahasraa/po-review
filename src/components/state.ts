import { INITIAL_DELIVERIES } from "@/logic/fixtures";
import type { POVersion } from "@/logic/types";
import {
  decide,
  deliver,
  deliverAll,
  emptyStore,
  formatChange,
  type Decision,
  type FieldChange,
  type POStore,
} from "@/logic/versions";

export type Tone = "error" | "info" | "success" | "warn";

export interface Banner {
  tone: Tone;
  title: string;
  changes?: FieldChange[];
  openVersion?: { poId: string; version: number };
}

export interface LogEntry {
  id: number;
  tone: Tone;
  text: string;
  poId?: string;
  at: string;
}

export interface State {
  store: POStore;
  selectedId: string | null;
  /** The version the operator's screen is showing. Sent with every decision. */
  viewedVersion: number | null;
  banner: Banner | null;
  log: LogEntry[];
  seq: number;
}

export type Action =
  | { type: "select"; poId: string }
  | { type: "openVersion"; poId: string; version: number }
  | { type: "deliver"; msg: POVersion; label: string }
  | { type: "decide"; decision: Decision }
  | { type: "dismissBanner" }
  | { type: "reset" };

export function initialState(): State {
  return {
    store: deliverAll(emptyStore(), INITIAL_DELIVERIES),
    selectedId: null,
    viewedVersion: null,
    banner: null,
    log: [{ id: 0, tone: "info", text: `Loaded ${INITIAL_DELIVERIES.length} POs into the queue`, at: "" }],
    seq: 1,
  };
}

function log(state: State, tone: Tone, text: string): Pick<State, "log" | "seq"> {
  const poId = text.match(/PO-\d+/)?.[0];
  const at = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return { log: [{ id: state.seq, tone, text, poId, at }, ...state.log].slice(0, 50), seq: state.seq + 1 };
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "select": {
      const rec = state.store.records[action.poId];
      if (!rec) return state;
      return { ...state, selectedId: action.poId, viewedVersion: rec.currentVersion, banner: null };
    }
    case "openVersion":
      return { ...state, selectedId: action.poId, viewedVersion: action.version, banner: null };

    case "deliver": {
      const { store, result } = deliver(state.store, action.msg);
      const id = `${result.poId} v${action.msg.version}`;
      switch (result.kind) {
        case "created":
          return { ...state, store, ...log(state, "info", `${action.label}: ${id} created`) };
        case "updated": {
          const what = result.changes.map(formatChange).join(", ") || "no field changes";
          const extra = result.reopened ? " — earlier decision re-opened for review" : "";
          return { ...state, store, ...log(state, "warn", `${action.label}: ${result.poId} now v${result.to} (${what})${extra}`) };
        }
        case "duplicate":
          return { ...state, ...log(state, "info", `${action.label}: ${id} already received — ignored (duplicate)`) };
        case "stale":
          return {
            ...state,
            ...log(state, "info", `${action.label}: ${id} is older than current v${result.currentVersion} — ignored, no rollback`),
          };
        case "conflict":
          return {
            ...state,
            ...log(state, "error", `${action.label}: ${id} differs from the stored v${result.version} — rejected (versions are immutable)`),
          };
      }
      return state;
    }

    case "decide": {
      if (!state.selectedId || state.viewedVersion == null) return state;
      const { store, result } = decide(state.store, state.selectedId, state.viewedVersion, action.decision);
      const verb = action.decision === "approved" ? "Approval" : "Rejection";
      if (result.ok) {
        return {
          ...state,
          store,
          banner: { tone: "success", title: `${result.poId} v${result.version} ${result.decision}` },
          ...log(state, "success", `${result.poId} v${result.version} ${result.decision}`),
        };
      }
      if (result.reason === "stale_version") {
        return {
          ...state,
          banner: {
            tone: "error",
            title: `${verb} blocked: you are viewing v${result.viewedVersion}, but v${result.currentVersion} is the current version.`,
            changes: result.changes,
            openVersion: { poId: result.poId, version: result.currentVersion },
          },
          ...log(state, "error", `${verb} of ${result.poId} v${result.viewedVersion} blocked — v${result.currentVersion} is current`),
        };
      }
      if (result.reason === "already_decided") {
        return {
          ...state,
          banner: { tone: "info", title: `${result.poId} v${result.version} is already ${result.status}.` },
        };
      }
      return state;
    }
    case "dismissBanner":
      return { ...state, banner: null };
    case "reset":
      return initialState();
  }
}
