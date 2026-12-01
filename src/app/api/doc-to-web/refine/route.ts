import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { requireBillingUser } from "@/lib/billing/server/http";
import { BillingError } from "@/lib/billing/server/config";
import { OPENROUTER_DEFAULT_MODEL, openRouterBody, readOpenRouterAnswer, REFINE_SYSTEM, RefineResult, type RefineRequest } from "@/lib/doc/refine";

export const runtime = "nodejs";
export const maxDuration = 120;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// The AI step of "동기화": picks among the rule engine's block candidates and fills empty hero copy.
// Signed-in users only, since every call costs money. Monthly allowances (e.g. 3 syncs for paid
// plans) are not decided yet; this is where that check will go.
function validRequest(value: unknown): value is RefineRequest {
  if (!value || typeof value !== "object") return false;
  const v = value as RefineRequest;
  return typeof v.site === "string" && Array.isArray(v.pages) && v.pages.length <= 40 && v.pages.every(p => p && typeof p.ref === "string" && typeof p.title === "string" && Array.isArray(p.sections) && p.sections.length <= 60
    && p.sections.every(s => s && typeof s.sid === "string" && typeof s.title === "string" && typeof s.excerpt === "string" && s.excerpt.length <= 600 && Array.isArray(s.candidates) && s.candidates.every(c => typeof c === "string")));
}

export async function POST(request: Request) {
  try { await requireBillingUser(request); }
  catch (error) { return json({ error: error instanceof BillingError ? error.code : "sign_in_required" }, 401); }
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  if (!openRouterKey && !process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return json({ error: "ai_unavailable" }, 503);
  if (Number(request.headers.get("content-length") ?? 0) > 400_000) return json({ error: "too_large" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (!validRequest(body)) return json({ error: "invalid_request" }, 400);

  // OpenRouter when its key is set (OPENROUTER_MODEL picks the model), else Anthropic directly.
  if (openRouterKey) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", headers: { Authorization: `Bearer ${openRouterKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(openRouterBody(process.env.OPENROUTER_MODEL || OPENROUTER_DEFAULT_MODEL, body.site, body.pages)),
      });
      if (res.status === 429) return json({ error: "ai_busy" }, 429);
      if (res.status === 402) { console.error("Refine failed: OpenRouter credits"); return json({ error: "ai_unavailable" }, 503); }
      if (!res.ok) { console.error(`Refine failed: OpenRouter ${res.status}`); return json({ error: "ai_failed" }, 502); }
      const result = readOpenRouterAnswer(await res.json());
      return result ? json({ result }) : json({ error: "ai_declined" }, 422);
    } catch {
      console.error("Refine failed: OpenRouter unreachable");
      return json({ error: "ai_failed" }, 502);
    }
  }

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(RefineResult) },
      system: REFINE_SYSTEM,
      messages: [{ role: "user", content: `<site name=${JSON.stringify(body.site)}>\n${JSON.stringify(body.pages)}\n</site>` }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return json({ error: "ai_declined" }, 422);
    return json({ result: response.parsed_output });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "ai_busy" }, 429);
    if (error instanceof Anthropic.APIError) { console.error(`Refine failed: ${error.status}`); return json({ error: "ai_failed" }, 502); }
    console.error("Refine failed");
    return json({ error: "ai_failed" }, 502);
  }
}
