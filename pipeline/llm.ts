// Thin OpenRouter client that asks for JSON and parses it defensively.
export const CLASSIFY_MODEL = process.env.CLASSIFY_MODEL ?? "anthropic/claude-haiku-5.5";
export const SYNTH_MODEL = process.env.SYNTH_MODEL ?? "anthropic/claude-sonnet-5.5";

export async function llmJson<T>(model: string, system: string, user: string, maxTokens = 4000): Promise<T> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY not set");
  for (let attempt = 1; ; attempt++) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    try {
      if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const raw: string = (await res.json()).choices?.[0]?.message?.content ?? "";
      const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
      return JSON.parse(raw.slice(start, end + 1)) as T;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}
