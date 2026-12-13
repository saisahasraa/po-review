import posJson from "../../data/purchase-orders.json";
import correctionJson from "../../data/po-009-correction.json";
import quoteJson from "../../data/quote.json";
import type { POVersion, Quote } from "./types";

export const QUOTE = quoteJson as Quote;

/** Initial inbox: PO-001…PO-008 (v1) and PO-009 v1. */
export const INITIAL_DELIVERIES = posJson as POVersion[];

/** PO-001…PO-008, the set used to score rules. */
export const SCORED_POS = INITIAL_DELIVERIES.filter((p) => p.poId !== "PO-009");

export const PO009_V1 = INITIAL_DELIVERIES.find((p) => p.poId === "PO-009")!;
export const PO009_V2 = correctionJson as POVersion;
