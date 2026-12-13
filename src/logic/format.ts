export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function formatConfidence(c: number): string {
  return c.toFixed(2);
}
