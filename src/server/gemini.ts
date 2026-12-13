import "server-only";

const DEFAULT_MODEL = "gemini-3.5-flash";
const TIMEOUT_MS = 25_000;

export class LLMError extends Error {}

/** Calls Gemini's REST API from the server. The key never leaves the server. */
export async function generateText(prompt: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new LLMError("GEMINI_API_KEY is not configured");
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 4096,
            thinkingConfig: { thinkingLevel: "low" },
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      },
    );
    if (!res.ok) throw new LLMError(`Gemini responded ${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!text) throw new LLMError("Gemini returned an empty draft");
    return text;
  } catch (err) {
    if (err instanceof LLMError) throw err;
    throw new LLMError(controller.signal.aborted ? "Gemini timed out" : "Gemini request failed");
  } finally {
    clearTimeout(timer);
  }
}
