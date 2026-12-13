import { compareToQuote, describeDifference, isLowConfidenceScan, LOW_CONFIDENCE_THRESHOLD } from "./compare";
import { formatINR } from "./format";
import type { POVersion, Quote } from "./types";

/**
 * The follow-up has two parts:
 *  - an internal check for the operator, written by code (never by the model), so the
 *    "check the original scan first" instruction is always present and never reaches the buyer;
 *  - a message to the buyer, written by the LLM from facts computed here.
 */
export function preSendCheck(po: POVersion): string | null {
  if (isLowConfidenceScan(po)) {
    return (
      `Check the original scanned PO first. The price was read at ${po.priceConfidence.toFixed(2)} confidence ` +
      `(below ${LOW_CONFIDENCE_THRESHOLD}), so ${formatINR(po.unitPrice)} may be a reading error. ` +
      "Only send this if the original shows the same values."
    );
  }
  if (po.source === "scan") {
    return "This PO is a scan. Compare the values in this message with the original document before sending.";
  }
  return null;
}

/** One specific request to the buyer for each mismatch, so the model doesn't have to guess what to ask. */
function asksFor(po: POVersion, quote: Quote): string[] {
  const asks: string[] = [];
  if (po.sku !== quote.sku) {
    asks.push(
      `SKU: the PO lists ${po.sku}, but quote ${quote.id} is for ${quote.sku}. Ask which item they need; if it is ${po.sku}, say we will send a separate quote for it.`,
    );
  }
  if (po.quantity !== quote.quantity) {
    const diff = describeDifference("quantity", po.quantity, quote.quantity);
    asks.push(
      `Quantity: the PO is for ${po.quantity} units, the quote covers ${quote.quantity} (${diff}). Ask them to confirm the quantity; offer an updated quote for ${po.quantity} units, or a revised PO for ${quote.quantity}.`,
    );
  }
  if (po.unitPrice !== quote.unitPrice) {
    const diff = describeDifference("unitPrice", po.unitPrice, quote.unitPrice);
    asks.push(
      `Unit price: the PO shows ${formatINR(po.unitPrice)}, the quoted price is ${formatINR(quote.unitPrice)} (${diff}). Ask them to send a revised PO at ${formatINR(quote.unitPrice)}, or tell us if they are working from a different quote.`,
    );
  }
  return asks;
}

export function buildFollowUpPrompt(po: POVersion, quote: Quote): string {
  const mismatches = compareToQuote(po, quote);
  const asks = asksFor(po, quote);
  const isScan = po.source === "scan";

  const facts = [
    `Their PO: ${po.poId}, version ${po.version}: SKU ${po.sku}, ${po.quantity} units at ${formatINR(po.unitPrice)} per unit.`,
    `Our approved quote ${quote.id}: SKU ${quote.sku}, ${quote.quantity} units at ${formatINR(quote.unitPrice)} per unit.`,
    mismatches.length
      ? `Differences: ${mismatches.map((m) => m.message).join("; ")}.`
      : "Differences: none. SKU, quantity and price all match the quote.",
  ];

  const whatToAsk = asks.length
    ? asks
    : [
        "Nothing differs, but this PO arrived as a scan, so we want written confirmation before processing. " +
          `Restate SKU ${po.sku}, ${po.quantity} units at ${formatINR(po.unitPrice)} per unit, and ask them to confirm by reply.`,
      ];

  return [
    "You write emails for the order desk of an Indian B2B distributor. A buyer sent us a purchase order (PO) that we cannot process yet.",
    "Write the email to the buyer. It will be sent as-is after a quick human review.",
    "",
    "Facts (use these values exactly; do not add any others):",
    ...facts.map((f) => `- ${f}`),
    "",
    "What to ask the buyer:",
    ...whatToAsk.map((a) => `- ${a}`),
    "",
    "Format:",
    `- First line: "Subject: " followed by a short subject that names ${po.poId}.`,
    "- Then a blank line, then: Hello,",
    `- Thank them for ${po.poId}, then state each difference in one plain sentence with both values.`,
    "- Make each request clear enough to answer in one reply. Use a short numbered list only when there are two or more separate questions; otherwise write it as a sentence.",
    "- Say we are holding the order until we hear back, and will process it promptly once confirmed.",
    '- End with "Thanks," on one line and "Order Desk" on the next.',
    "",
    "Rules:",
    "- Polite, direct, professional. 60 to 120 words, not counting the subject.",
    "- Write differences in words (e.g. '₹50 more per unit', '2 more units'), never as +/- figures or percentages.",
    "- Plain text only: no markdown, no bold, no placeholders in square brackets, no names you were not given.",
    "- Do not blame the buyer. Do not mention internal rules, automation, review queues or AI.",
    isScan
      ? "- Do not mention scanning, OCR or confidence scores. Phrase values as 'your PO shows' or 'our copy of your PO shows'."
      : "- Phrase values as 'your PO shows'.",
    "- Do not offer discounts, change prices or promise delivery dates.",
  ].join("\n");
}

/** Light clean-up of model output: drop markdown emphasis and stray code fences. */
export function tidyDraft(text: string): string {
  return text
    .replace(/^```[a-z]*\s*|\s*```$/g, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
