import { rawUrl } from "@/lib/doc/raw-url";
import { fetchGithubBundle, parseGithub } from "@/lib/doc/github";
import { platformDoc } from "@/lib/doc/platforms";
import { notDocument } from "@/lib/doc/sources";
import { allowedByRobots, apiFetch, FetchRefused, rateLimited, safeFetch, visitorOf } from "@/lib/doc/safe-fetch";

export const runtime = "nodejs";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Fetches one document by address so a site can sync from it later: a GitHub repository (README and
// linked docs), a writing platform's post or profile (dev.to, velog, GitLab: Markdown from its API),
// a raw Markdown file (gist, HackMD, any .md link), or else a web page (HTML, turned into Markdown
// in the browser). `crawl: true` marks a page the site crawl found by itself: robots.txt applies.
const MAX = 2_000_000;

export async function POST(request: Request) {
  let body: { url?: unknown; crawl?: unknown };
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  if (rateLimited(visitorOf(request))) return json({ error: "rate_limited" }, 429);
  // A GitHub repository, folder or file: its README (or that file) and the documents it links to.
  const github = typeof body.url === "string" ? parseGithub(body.url.slice(0, 1000)) : null;
  if (github) {
    try { return json({ github: await fetchGithubBundle(github) }); }
    catch (error) { return json({ error: error instanceof Error && error.message === "readme_not_found" ? "readme_not_found" : "fetch_failed" }, error instanceof Error && error.message === "readme_not_found" ? 404 : 502); }
  }
  const url = typeof body.url === "string" ? rawUrl(body.url.slice(0, 1000)) : null;
  if (!url) return json({ error: "invalid_url" }, 400);
  // Video, social, map and shop hosts hold no documents to build from.
  if (notDocument(url.hostname)) return json({ error: "not_document" }, 400);
  try {
    const platform = await platformDoc(url, apiFetch).catch(() => null);
    if (platform) return platform.text.length > MAX ? json({ error: "too_large" }, 413) : json(platform);
    if (body.crawl === true && !(await allowedByRobots(url))) return json({ error: "robots_disallowed" }, 403);
    const res = await safeFetch(url, { headers: { Accept: "text/markdown, text/plain;q=0.9, text/html;q=0.8, */*;q=0.1" } });
    if (!res.ok) return json({ error: res.status === 404 ? "not_found" : "fetch_failed" }, 502);
    if (Number(res.headers.get("content-length") ?? 0) > 3_000_000) return json({ error: "too_large" }, 413);
    const type = res.headers.get("content-type") ?? "";
    // A web page comes back as HTML; the browser turns its main content into Markdown (doc/client.ts).
    if (/text\/html/.test(type) && !/\.(md|markdown)$/i.test(url.pathname)) {
      const html = await res.text();
      if (html.length > 3_000_000) return json({ error: "too_large" }, 413);
      return json({ html, url: rawUrl(res.url || url.href)?.href ?? url.href });
    }
    if (!/^(text\/|application\/(json|xml|octet-stream))/.test(type) && type) return json({ error: "not_markdown" }, 415);
    let text = await res.text(), final = (res.url && rawUrl(res.url)) || url;
    // A git symlink comes back as one line naming the real file: follow it once.
    const pointer = text.trim();
    if (pointer.length < 300 && !pointer.includes("\n") && /^[\w./-]+\.(md|markdown|mdx)$/i.test(pointer)) {
      const target = rawUrl(new URL(pointer, url).href);
      const again = target ? await safeFetch(target).catch(() => null) : null;
      if (target && again?.ok) { text = await again.text(); final = target; }
    }
    if (text.length > MAX) return json({ error: "too_large" }, 413);
    return json({ text, url: final.href });
  } catch (error) {
    if (error instanceof FetchRefused) return json({ error: error.message }, 400);
    return json({ error: "fetch_failed" }, 502);
  }
}
