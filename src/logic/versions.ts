import type { POVersion } from "./types";

export type POStatus = "in_review" | "approved" | "rejected";
export type Decision = "approved" | "rejected";

export interface PORecord {
  poId: string;
  currentVersion: number;
  /** Every version ever accepted, keyed by version number. Versions are immutable. */
  versions: Record<number, POVersion>;
  status: POStatus;
  /** Version the last approve/reject applied to. */
  decidedVersion?: number;
  /** Set when a newer version arrived after a decision and re-opened the PO. */
  reopenedFrom?: { decision: Decision; version: number };
}

export interface POStore {
  /** Queue order (first-seen). Exactly one entry per PO id. */
  order: string[];
  records: Record<string, PORecord>;
}

export interface FieldChange {
  field: keyof POVersion;
  label: string;
  from: string | number;
  to: string | number;
}

export type DeliveryResult =
  | { kind: "created"; poId: string; version: number }
  | { kind: "updated"; poId: string; from: number; to: number; changes: FieldChange[]; reopened: boolean }
  | { kind: "duplicate"; poId: string; version: number }
  | { kind: "stale"; poId: string; version: number; currentVersion: number }
  | { kind: "conflict"; poId: string; version: number };

export type DecisionResult =
  | { ok: true; poId: string; version: number; decision: Decision }
  | { ok: false; reason: "not_found"; poId: string }
  | {
      ok: false;
      reason: "stale_version";
      poId: string;
      viewedVersion: number;
      currentVersion: number;
      changes: FieldChange[];
    }
  | { ok: false; reason: "already_decided"; poId: string; status: POStatus; version: number };

export const emptyStore = (): POStore => ({ order: [], records: {} });

const DIFF_FIELDS: [keyof POVersion, string][] = [
  ["sku", "SKU"],
  ["quantity", "Qty"],
  ["unitPrice", "Price"],
  ["source", "Source"],
  ["priceConfidence", "Price confidence"],
];

export function diffVersions(a: POVersion, b: POVersion): FieldChange[] {
  return DIFF_FIELDS.filter(([f]) => a[f] !== b[f]).map(([field, label]) => ({
    field,
    label,
    from: a[field],
    to: b[field],
  }));
}

function sameContent(a: POVersion, b: POVersion): boolean {
  return a.version === b.version && diffVersions(a, b).length === 0;
}

/**
 * Applies an inbound PO message. Idempotent and order-safe:
 *  - unknown PO           → created
 *  - newer version        → becomes current (older versions kept for diffing)
 *  - same version, same   → duplicate, ignored
 *  - same version, differ → conflict, ignored (versions are immutable)
 *  - older version        → stale (late/replayed), ignored — never rolls back (checked first)
 * Never adds a second record for the same PO id.
 */
export function deliver(store: POStore, msg: POVersion): { store: POStore; result: DeliveryResult } {
  const existing = store.records[msg.poId];

  if (!existing) {
    const record: PORecord = {
      poId: msg.poId,
      currentVersion: msg.version,
      versions: { [msg.version]: msg },
      status: "in_review",
    };
    return {
      store: { order: [...store.order, msg.poId], records: { ...store.records, [msg.poId]: record } },
      result: { kind: "created", poId: msg.poId, version: msg.version },
    };
  }

  if (msg.version < existing.currentVersion) {
    return {
      store,
      result: { kind: "stale", poId: msg.poId, version: msg.version, currentVersion: existing.currentVersion },
    };
  }

  const known = existing.versions[msg.version];
  if (known) {
    return {
      store,
      result: sameContent(known, msg)
        ? { kind: "duplicate", poId: msg.poId, version: msg.version }
        : { kind: "conflict", poId: msg.poId, version: msg.version },
    };
  }

  const prev = existing.versions[existing.currentVersion];
  const wasDecided = existing.status !== "in_review";
  const record: PORecord = {
    ...existing,
    currentVersion: msg.version,
    versions: { ...existing.versions, [msg.version]: msg },
    // A new version always needs a fresh decision.
    status: "in_review",
    decidedVersion: undefined,
    reopenedFrom:
      wasDecided && existing.decidedVersion !== undefined
        ? { decision: existing.status as Decision, version: existing.decidedVersion }
        : existing.reopenedFrom,
  };
  return {
    store: { ...store, records: { ...store.records, [msg.poId]: record } },
    result: {
      kind: "updated",
      poId: msg.poId,
      from: existing.currentVersion,
      to: msg.version,
      changes: diffVersions(prev, msg),
      reopened: wasDecided,
    },
  };
}

export function deliverAll(store: POStore, msgs: POVersion[]): POStore {
  return msgs.reduce((s, m) => deliver(s, m).store, store);
}

/**
 * Approve/reject with optimistic concurrency: the caller must pass the version
 * it was looking at. If that is not the current version the decision is refused.
 */
export function decide(
  store: POStore,
  poId: string,
  viewedVersion: number,
  decision: Decision,
): { store: POStore; result: DecisionResult } {
  const record = store.records[poId];
  if (!record) return { store, result: { ok: false, reason: "not_found", poId } };

  if (viewedVersion !== record.currentVersion) {
    const viewed = record.versions[viewedVersion];
    const current = record.versions[record.currentVersion];
    return {
      store,
      result: {
        ok: false,
        reason: "stale_version",
        poId,
        viewedVersion,
        currentVersion: record.currentVersion,
        changes: viewed ? diffVersions(viewed, current) : [],
      },
    };
  }

  if (record.status !== "in_review") {
    return {
      store,
      result: { ok: false, reason: "already_decided", poId, status: record.status, version: record.currentVersion },
    };
  }

  const updated: PORecord = { ...record, status: decision, decidedVersion: viewedVersion, reopenedFrom: undefined };
  return {
    store: { ...store, records: { ...store.records, [poId]: updated } },
    result: { ok: true, poId, version: viewedVersion, decision },
  };
}

export function currentVersionOf(record: PORecord): POVersion {
  return record.versions[record.currentVersion];
}

export function formatChange(c: FieldChange): string {
  const fmt = (v: string | number) =>
    c.field === "unitPrice" ? `₹${Number(v).toLocaleString("en-IN")}` : String(v);
  return `${c.label} ${fmt(c.from)} → ${fmt(c.to)}`;
}
