/** Optional AI interpretation. The API key stays on the server. */
export async function handleParse(
  method: string | undefined,
  raw: string,
  env: Record<string, string | undefined>,
): Promise<{ status: number; body: unknown }> {
  if (method !== 'POST') return { status: 405, body: { error: 'POST only' } };
  if (!env.ANTHROPIC_API_KEY) return { status: 503, body: { error: 'AI not configured' } };
  let text: unknown;
  try { text = JSON.parse(raw).text; } catch { return { status: 400, body: { error: 'Bad JSON' } }; }
  if (typeof text !== 'string' || !text || text.length > 500) return { status: 400, body: { error: 'Bad text' } };
  // Never forward anything that looks like a Stellar secret key.
  if (/S[A-Z2-7]{55}/i.test(text)) return { status: 400, body: { error: 'Secret keys are not accepted' } };
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: env.AI_MODEL || 'claude-haiku-5-5',
        max_tokens: 300,
        system: 'Classify a Stellar wallet request. Reply with JSON only: {"intent":"send"|"balance"|"history"|"unknown","amount":string|null,"asset":"XLM"|"USDC"|null,"recipient":string|null}. Copy values exactly from the message. Never invent them. Use "unknown" for refusals, negations, questions about sending, or several payments.',
        messages: [{ role: 'user', content: text }],
      }),
    });
    if (!r.ok) return { status: 502, body: { error: 'AI request failed' } };
    const data = (await r.json()) as { content?: { type: string; text?: string }[] };
    const out = data.content?.find((c) => c.type === 'text')?.text ?? '';
    return { status: 200, body: JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) };
  } catch {
    return { status: 502, body: { error: 'AI request failed' } };
  }
}
