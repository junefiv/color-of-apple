import { fetchNotionSource, NotionError } from "@/lib/doc/notion";
import { fetchPublicNotionSource } from "@/lib/doc/notion-public";
import { apiFetch, rateLimited, visitorOf } from "@/lib/doc/safe-fetch";

export const runtime = "nodejs";
export const maxDuration = 120;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Reads a Notion page tree and returns it as a DocSource: without a token, as a page published to the
// web (anyone may read it); with the person's integration token (or the server's NOTION_TOKEN), any
// page shared with that integration. Notion-hosted images are copied in as data URLs before their signed
// links expire. The token is used for this request only and never stored here.
const MAX_IMAGE = 2_400_000;
const MAX_TOTAL = 24_000_000;

export async function POST(request: Request) {
  let body: { url?: unknown; token?: unknown };
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (rateLimited(visitorOf(request))) return json({ error: "rate_limited" }, 429);
  const url = typeof body.url === "string" ? body.url.slice(0, 600) : "";
  const given = typeof body.token === "string" ? body.token.trim().slice(0, 200) : "";
  if (!url) return json({ error: "invalid_page" }, 400);
  if (!given) {
    try { return json({ source: await fetchPublicNotionSource(url, apiFetch) }); }
    catch (error) {
      if (!(error instanceof NotionError) || error.code !== "notion_private" || !process.env.NOTION_TOKEN) {
        if (error instanceof NotionError) return json({ error: error.code }, error.status);
        console.error("Public Notion import failed");
        return json({ error: "notion_failed" }, 502);
      }
    }
  }
  const token = given || process.env.NOTION_TOKEN || "";
  if (!token) return json({ error: "notion_token_required" }, 400);
  let total = 0;
  const inline = async (src: string) => {
    if (total > MAX_TOTAL) return "";
    const res = await fetch(src, { cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpeg|webp|gif|svg\+xml)/.test(type)) return "";
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_IMAGE) return "";
    total += bytes.length;
    return `data:${type.split(";")[0]};base64,${bytes.toString("base64")}`;
  };
  try {
    const source = await fetchNotionSource(url, token, { inline });
    return json({ source });
  } catch (error) {
    if (error instanceof NotionError) return json({ error: error.code }, error.status);
    console.error("Notion import failed");
    return json({ error: "notion_failed" }, 502);
  }
}
