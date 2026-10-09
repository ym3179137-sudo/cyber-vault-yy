// ECHO AI — "Owner server" provider.
// Keeps your AI key secret on Supabase instead of inside the web page.
// Routes through OpenRouter, so every model works through it (Claude, ChatGPT,
// Gemini, Grok, Llama, DeepSeek…) with one key.
//
// Set these in Supabase → Edge Functions → Secrets:
//   OPENROUTER_API_KEY   required  (give the key a monthly credit limit on openrouter.ai)
//   ALLOWED_MODELS        optional  comma list, e.g. "openrouter/auto,anthropic/claude-sonnet-5" (empty = any)
//   MAX_TOKENS             optional  hard cap per answer (default 1400)

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Simple per-IP limit so strangers can't burn through your credits.
const hits = new Map<string, number[]>();
const PER_MINUTE = 20;

// If the client asked for the default router and it fails (rate-limited, momentarily
// down, or the model was retired), fall back through this short list of solid,
// currently-available models before giving up — so ECHO stays answering.
const FALLBACK_CHAIN = [
  "openrouter/auto",
  "anthropic/claude-haiku-4.5",
  "openai/gpt-5.4-mini",
  "google/gemini-3-flash",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const ip = (req.headers.get("x-forwarded-for") || "anon").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= PER_MINUTE) return json({ error: "Too many requests — wait a minute" }, 429);
  recent.push(now);
  hits.set(ip, recent);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }

  const requestedModel = String(body.model || "openrouter/auto");
  const allowed = (Deno.env.get("ALLOWED_MODELS") || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.length && !allowed.includes(requestedModel)) {
    return json({ error: "Model not allowed by the owner: " + requestedModel }, 403);
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : [];
  if (!messages.length) return json({ error: "No messages" }, 400);

  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return json({ error: "OPENROUTER_API_KEY secret is not set" }, 500);

  const cap = Number(Deno.env.get("MAX_TOKENS") || 1400);
  const maxTokens = Math.min(Number(body.max_tokens) || cap, cap);
  const temperature = typeof body.temperature === "number" ? body.temperature : 0.35;

  // Only chain through fallbacks when the caller left the model as the default router
  // (or the owner's ALLOWED_MODELS list is empty) and a candidate isn't excluded by it.
  // A caller that named a specific model gets exactly that model, or a clear error.
  const candidates = requestedModel === "openrouter/auto"
    ? FALLBACK_CHAIN.filter((m) => !allowed.length || allowed.includes(m))
    : [requestedModel];

  let lastStatus = 502;
  let lastBody = '{"error":"No model candidates available"}';
  for (const model of candidates) {
    let upstream: Response;
    try {
      upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "ECHO AI" },
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature }),
      });
    } catch (err) {
      lastStatus = 502;
      lastBody = JSON.stringify({ error: "Network error reaching OpenRouter: " + String(err) });
      continue;
    }
    if (upstream.ok) {
      const text = await upstream.text();
      return new Response(text, { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    lastStatus = upstream.status;
    lastBody = await upstream.text();
    // Only keep trying the chain for retryable failures; a real error (bad key, bad
    // request shape) will fail the same way on every candidate, so stop immediately.
    if (upstream.status !== 429 && upstream.status < 500) break;
  }
  return new Response(lastBody, { status: lastStatus, headers: { ...CORS, "Content-Type": "application/json" } });
});
