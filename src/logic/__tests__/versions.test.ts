import { describe, expect, it } from "vitest";
import { INITIAL_DELIVERIES, PO009_V1, PO009_V2 } from "../fixtures";
import { decide, deliver, deliverAll, emptyStore, formatChange } from "../versions";

const seeded = () => deliverAll(emptyStore(), INITIAL_DELIVERIES);

describe("PO-009 correction mid-review", () => {
  it("starts with PO-009 v1 in review", () => {
    const s = seeded();
    expect(s.order).toHaveLength(9);
    expect(s.records["PO-009"]).toMatchObject({ currentVersion: 1, status: "in_review" });
  });

  it("delivering v2 updates the current version and reports Qty 10 → 12", () => {
    const { store, result } = deliver(seeded(), PO009_V2);
    expect(result.kind).toBe("updated");
    if (result.kind !== "updated") throw new Error();
    expect(result.changes.map(formatChange)).toEqual(["Qty 10 → 12"]);
    expect(store.records["PO-009"].currentVersion).toBe(2);
  });

  it("blocks approving v1 after v2 arrived, and shows what changed", () => {
    const s = deliver(seeded(), PO009_V2).store;
    const { store, result } = decide(s, "PO-009", 1, "approved");
    expect(result).toMatchObject({ ok: false, reason: "stale_version", viewedVersion: 1, currentVersion: 2 });
    if (result.ok || result.reason !== "stale_version") throw new Error();
    expect(result.changes.map(formatChange)).toEqual(["Qty 10 → 12"]);
    expect(store.records["PO-009"].status).toBe("in_review");
  });

  it("allows approving v2 once it is opened", () => {
    const s = deliver(seeded(), PO009_V2).store;
    const { store, result } = decide(s, "PO-009", 2, "approved");
    expect(result.ok).toBe(true);
    expect(store.records["PO-009"]).toMatchObject({ status: "approved", decidedVersion: 2 });
  });

  it("replaying v1 neither duplicates PO-009 nor rolls back to v1", () => {
    const s = deliver(seeded(), PO009_V2).store;
    const { store, result } = deliver(s, PO009_V1);
    expect(result).toMatchObject({ kind: "stale", version: 1, currentVersion: 2 });
    expect(store).toBe(s);
    expect(store.order.filter((id) => id === "PO-009")).toHaveLength(1);
    expect(store.records["PO-009"].currentVersion).toBe(2);
  });

  it("replaying v2 is a no-op duplicate", () => {
    const s = deliver(seeded(), PO009_V2).store;
    const { store, result } = deliver(s, PO009_V2);
    expect(result.kind).toBe("duplicate");
    expect(store).toBe(s);
  });

  it("a different payload under an existing version number is rejected as a conflict", () => {
    const s = deliver(seeded(), PO009_V2).store;
    const { store, result } = deliver(s, { ...PO009_V2, quantity: 99 });
    expect(result.kind).toBe("conflict");
    expect(store.records["PO-009"].versions[2].quantity).toBe(12);
  });

  it("a new version after a decision re-opens the PO", () => {
    const approved = decide(seeded(), "PO-009", 1, "approved").store;
    const { store, result } = deliver(approved, PO009_V2);
    expect(result).toMatchObject({ kind: "updated", reopened: true });
    expect(store.records["PO-009"]).toMatchObject({
      status: "in_review",
      reopenedFrom: { decision: "approved", version: 1 },
    });
  });

  it("cannot decide the same version twice", () => {
    const approved = decide(seeded(), "PO-001", 1, "approved").store;
    expect(decide(approved, "PO-001", 1, "rejected").result).toMatchObject({ ok: false, reason: "already_decided" });
  });
});
