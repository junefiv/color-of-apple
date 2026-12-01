import { rawUrl } from "@/lib/doc/raw-url";
import { fetchGithubBundle, parseGithub } from "@/lib/doc/github";

export const runtime = "nodejs";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Fetches one Markdown document by address so a site can sync from it later: a raw GitHub file,
// a GitHub page (turned into its raw form), a gist, HackMD/HedgeDoc, or any https .md link.
const MAX = 2_000_000;

export async function POST(request: Request) {
  let body: { url?: unknown };
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  // A GitHub repository, folder or file: its README (or that file) and the documents it links to.
  const github = typeof body.url === "string" ? parseGithub(body.url.slice(0, 1000)) : null;
  if (github) {
    try { return json({ github: await fetchGithubBundle(github) }); }
    catch (error) { return json({ error: error instanceof Error && error.message === "readme_not_found" ? "readme_not_found" : "fetch_failed" }, error instanceof Error && error.message === "readme_not_found" ? 404 : 502); }
  }
  const url = typeof body.url === "string" ? rawUrl(body.url.slice(0, 1000)) : null;
  if (!url) return json({ error: "invalid_url" }, 400);
  try {
    const res = await fetch(url, { cache: "no-store", redirect: "follow", headers: { Accept: "text/markdown, text/plain;q=0.9, */*;q=0.1" } });
    // A redirect may not land on a private address either.
    if (res.url && rawUrl(res.url) === null) return json({ error: "invalid_url" }, 400);
    if (!res.ok) return json({ error: res.status === 404 ? "not_found" : "fetch_failed" }, 502);
    const type = res.headers.get("content-type") ?? "";
    // A web page comes back as HTML; the browser turns its main content into Markdown (doc/client.ts).
    if (/text\/html/.test(type) && !/\.(md|markdown)$/i.test(url.pathname)) {
      const html = await res.text();
      if (html.length > 3_000_000) return json({ error: "too_large" }, 413);
      return json({ html, url: rawUrl(res.url || url.href)?.href ?? url.href });
    }
    if (!/^(text\/|application\/(json|xml|octet-stream))/.test(type) && type) return json({ error: "not_markdown" }, 415);
    let text = await res.text(), final = url;
    // A git symlink comes back as one line naming the real file: follow it once.
    const pointer = text.trim();
    if (pointer.length < 300 && !pointer.includes("\n") && /^[\w./-]+\.(md|markdown|mdx)$/i.test(pointer)) {
      const target = rawUrl(new URL(pointer, url).href);
      const again = target ? await fetch(target, { cache: "no-store", redirect: "follow" }) : null;
      if (target && again?.ok && (!again.url || rawUrl(again.url))) { text = await again.text(); final = target; }
    }
    if (text.length > MAX) return json({ error: "too_large" }, 413);
    return json({ text, url: final.href });
  } catch {
    return json({ error: "fetch_failed" }, 502);
  }
}
