# PO Review

A one-screen app where an operator reviews purchase orders against an approved quote (SKU A100, qty 10, ₹1,300).

Built with Next.js (App Router) and TypeScript. Light and dark themes (follows the system setting; toggle in the header). It has no database: fixtures live in `data/`, and review state is held in the browser.

## Layout

```
src/
  app/page.tsx              one-screen UI entry
  app/api/draft/route.ts    server-side LLM endpoint (Gemini)
  components/               queue, PO detail, inbound-message demo, rule comparison, draft panel
  server/gemini.ts          Gemini REST call (server-only, 15 s timeout)
  logic/                    framework-free business logic + tests
    versions.ts             PO version store: idempotent delivery, stale-approval guard
    rules.ts                clearance rules (Rule 1, Rule 2, rejected alternative)
    evaluation.ts           scoring + N/A-safe ratios
    compare.ts              field-by-field comparison and reason strings
    followup.ts             LLM prompt builder
    answerKey.ts            verified outcomes, imported only for scoring
data/
  quote.json                approved quote
  purchase-orders.json      PO-001…PO-008 v1, PO-009 v1
  po-009-correction.json    PO-009 v2 (qty 12)
  verified-outcomes.json    answer key, used only for scoring
```

## How the requirements are met

**Versions and stale writes (PO-009).** Each PO record keeps a `currentVersion` and all immutable versions it has received. The screen remembers which version it is *showing*. Approve and Reject send that version, and `decide()` refuses the action if it isn't current (optimistic concurrency). The refusal includes the diff (`Qty 10 → 12`) and an **Open v2** action.

**Duplicate and out-of-order delivery.** `deliver()` is idempotent and keyed by `(poId, version)`:
- an older version (a late or replayed message) is ignored and never rolls back the PO;
- the same version with the same content is ignored as a duplicate;
- the same version with *different* content is rejected as a conflict, because versions are immutable;
- a new version arriving after a decision re-opens the PO for review.

The queue holds one entry per PO id.

**Rules never see the answer key.** A rule's signature is `evaluate(po, quote)`. Verified outcomes live in a separate file, and only `evaluation.ts` reads them, after the rule has decided. A test flips every verified outcome and asserts that the rule decisions don't change.

## Rule comparison (PO-001…PO-008)

| Rule | Auto-clears / total | Incorrect / auto-clears | Scans: auto-clears | Scans: incorrect |
|---|---|---|---|---|
| Rule 1 · Exact match | 4/8 | 1/4 (PO-006) | 3/4 | 1/3 |
| **Rule 2 · Exact match + digital source** (live) | 1/8 | 0/1 | 0/4 | N/A |
| *Rejected: exact match + confidence ≥ 0.9* | 3/8 | 1/3 | 2/4 | 1/2 |

**Why Rule 2.** A wrong auto-clear means accepting a bad order. A missed auto-clear only costs a reviewer a minute. PO-006 was extracted as ₹1,300 at **0.98** confidence, but the real price was ₹1,800. That makes extraction confidence an unreliable signal. A confidence threshold still clears PO-006 and drops PO-007, which was correct, so its error rate gets *worse*. Rule 2 never auto-clears a scan, so its scan error rate is **N/A**: it made no scan clears, which is not the same as scoring 0%.

**The cost.** Rule 2 gives up the clean scans (PO-005, PO-007). To win those back safely, use a check that doesn't rely on the extractor's own confidence, such as a second extraction pass or a sampled human spot-check. With only eight samples, these rates show a direction, not a precise measure.

The rule runs in **recommend mode**. Every PO enters the operator queue with the rule's recommendation and reason, and the operator confirms. This is why PO-009 v1 starts in manual review even though it is eligible.

## LLM follow-up

- **Draft follow-up** appears only when the live rule says *Needs review*.
- The browser POSTs the PO fields to `/api/draft`. The server uses its own copy of the quote and computes the mismatches in code, together with one specific request per mismatch (revised PO at the quoted price, confirm the quantity or get an updated quote, confirm the SKU). It then calls Gemini (`gemini-3.5-flash`, low thinking) with `GEMINI_API_KEY`, which exists only in server env vars.
- The draft is an **email to the buyer**: subject, the differences in plain words, a clear ask, and a note that the order is on hold. It is editable, and *Copy message* copies only the email.
- Scans also get a **Before you send** check for the operator, written by code rather than the model, so it always appears and never ends up in the buyer's email. For confidence below 0.9 (for example PO-008, at 0.61), it says to **check the original scanned PO first** and to send only if the original shows the same values.
- If the call errors, times out (25 s), or returns nothing, the panel shows **Draft unavailable** and the rest of the screen keeps working. The *Simulate LLM failure* checkbox lets you test this on the deployed app.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your Gemini key
npm run dev                  # http://localhost:3000
npm test                     # logic tests (vitest)
```

## Deploy (Vercel)

1. Push this repo to GitHub.
2. In Vercel, import the repo. The framework is detected as Next.js automatically.
3. Under Settings → Environment Variables, add `GEMINI_API_KEY` (mark it Sensitive). `GEMINI_MODEL` is optional and defaults to `gemini-3.5-flash`.
4. Deploy. After you change environment variables, redeploy.
