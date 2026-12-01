import { parseGithub, rawGithub } from "@/lib/doc/github";
import { notionPageId } from "@/lib/doc/notion";
import { PublicNotion } from "@/lib/doc/notion-public";
import { containsCode, OWNER_CODE } from "@/lib/doc/ownership";
import { platformDoc } from "@/lib/doc/platforms";
import { rawUrl } from "@/lib/doc/raw-url";
import { apiFetch, rateLimited, safeFetch, visitorOf } from "@/lib/doc/safe-fetch";

export const runtime = "nodejs";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const text = async (res: Response | null) => res && res.ok ? (await res.text()).slice(0, 3_000_000) : "";

// "내 글이 맞나요?": reads the original again and looks for the site's code where only its owner can
// put it (the README or a coa-verify.txt file, the Notion page, the blog profile, the site's page or
// its /coa-verify.txt). Nothing is stored here; the answer is only whether the code was found.
async function readsFor(kind: string, address: string): Promise<string[]> {
  const github = parseGithub(address);
  if (github) {
    const out: string[] = [];
    for (const name of ["README.md", "readme.md", "coa-verify.txt", "SKILL.md", "index.md"]) out.push(await text(await apiFetch(rawGithub(github, github.path && github.file ? github.path.replace(/[^/]*$/, name) : name)).catch(() => null)));
    return out;
  }
  if (kind === "notion" || /notion\.(so|site)\//.test(address)) {
    const id = notionPageId(address);
    if (!id) return [];
    const notion = new PublicNotion(apiFetch);
    await notion.loadPage(id);
    return [[...notion.blocks.values()].map(b => JSON.stringify(b.properties ?? {})).join("\n")];
  }
  const url = rawUrl(address);
  if (!url) return [];
  const out: string[] = [];
  // Blog platforms: the profile (velog's one-line intro comes in its listing; dev.to's bio from its API).
  const platform = await platformDoc(url, apiFetch).catch(() => null);
  if (platform) out.push(platform.text);
  const devto = url.hostname.replace(/^www\./, "") === "dev.to" ? url.pathname.split("/").filter(Boolean)[0] : "";
  if (devto) out.push(await text(await apiFetch(`https://dev.to/api/users/by_username?url=${encodeURIComponent(devto)}`).catch(() => null)));
  if (!platform && !devto) {
    out.push(await text(await safeFetch(url).catch(() => null)));
    out.push(await text(await safeFetch(`${url.origin}/coa-verify.txt`).catch(() => null)));
  }
  return out;
}

export async function POST(request: Request) {
  let body: { url?: unknown; kind?: unknown; code?: unknown };
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (rateLimited(`verify:${visitorOf(request)}`)) return json({ error: "rate_limited" }, 429);
  const url = typeof body.url === "string" ? body.url.slice(0, 1000) : "";
  const code = typeof body.code === "string" ? body.code : "";
  const kind = typeof body.kind === "string" ? body.kind : "";
  if (!url || !OWNER_CODE.test(code)) return json({ error: "invalid_request" }, 400);
  try {
    const found = (await readsFor(kind, url)).some(t => containsCode(t, code));
    return json({ verified: found });
  } catch {
    return json({ error: "fetch_failed" }, 502);
  }
}
