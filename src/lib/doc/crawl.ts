import { readBundle, type BundleFile } from "./bundle";
import type { DocSource } from "./types";

// A site's address → its pages, by following its links breadth first. The home page and the two
// link levels under it (1depth and 2depth menus) are read first, quickly, so the site can be shown;
// deeper pages keep coming in the background while the person looks around.
//
// It stays a guest on the site it reads:
// - only links inside the same site (same host; for a platform, the same author) are followed;
// - page, depth, link-per-page, size and time limits cap one crawl;
// - addresses that never hold content (sign-in, cart, search, feeds, tag and date archives, files)
//   and crawler traps (repeating path parts, very long addresses) are skipped;
// - a page that is mostly links to many other sites (a link farm) is kept as text only: none of its
//   links are followed;
// - the server checks every request again (public hosts only, robots.txt, a rate limit).

export type CrawlFetch = (url: string, found: boolean) => Promise<{ markdown: string; url: string } | null>;
export type CrawledPage = { key: string; url: string; file: string; text: string; depth: number; parent: string | null; farm: boolean };
export type CrawlProgress = { phase: "fast" | "background" | "done" | "stopped"; pages: number; queued: number; error?: string };
export type CrawlOptions = { fastDepth?: number; fastPages?: number; maxPages?: number; maxDepth?: number; concurrency?: number; fastMs?: number; linksPerPage?: number; maxBytes?: number };
export const CRAWL_DEFAULTS: Required<CrawlOptions> = { fastDepth: 2, fastPages: 30, maxPages: 150, maxDepth: 6, concurrency: 6, fastMs: 15_000, linksPerPage: 80, maxBytes: 30_000_000 };

// Query parameters that pick a page (WordPress ?p=, ?page_id=); all others are dropped.
const KEEP_QUERY = /^(p|page_id|id)$/;
export function pageKey(input: string): string {
  let url: URL;
  try { url = new URL(input); } catch { return input; }
  const query = [...url.searchParams].filter(([k]) => KEEP_QUERY.test(k)).sort().map(([k, v]) => `${k}=${v}`).join("&");
  const path = decodeURIComponent(url.pathname).replace(/\/index\.(html?|md)$/i, "/").replace(/\.(html?|md|markdown)$/i, "").replace(/\/+$/, "");
  return `${url.hostname.replace(/^www\./, "").toLowerCase()}${path}${query ? `?${query}` : ""}`;
}

// The part of the web one crawl may walk: the same host, and on a writing platform the same author.
export function scopeFor(start: string): (url: URL) => boolean {
  const s = new URL(start);
  const host = s.hostname.replace(/^www\./, "").toLowerCase();
  const first = s.pathname.split("/").filter(Boolean)[0] ?? "";
  const author = host === "velog.io" && first.startsWith("@") ? `/${first}` : host === "dev.to" && first ? `/${first}` : host === "gitlab.com" ? `/${s.pathname.split("/-/")[0].replace(/^\/+|\/+$/g, "")}` : "";
  return (url) => /^https:$/.test(url.protocol) && url.hostname.replace(/^www\./, "").toLowerCase() === host && (!author || url.pathname === author || url.pathname.startsWith(`${author}/`));
}

const FILE = /\.(pdf|zip|gz|tgz|rar|7z|png|jpe?g|gif|webp|svg|ico|bmp|avif|mp4|mov|avi|webm|mp3|wav|ogg|dmg|exe|msi|apk|iso|css|js|mjs|json|xml|rss|atom|ics|csv|txt|xlsx?|docx?|pptx?|woff2?|ttf|otf|eot)$/i;
const NO_CONTENT = /\/(~[^/]*|login|logout|log-in|sign-?in|sign-?up|register|auth|oauth|sso|cart|checkout|basket|account|my-?page|admin|wp-admin|wp-login\.php|wp-json|search|feed|rss|print|share|comments?|reply|edit|cdn-cgi|tags?|categor(y|ies)|archives?|author|page\/\d+)(\/|$)/i;
export function skipUrl(url: URL): boolean {
  if (url.href.length > 400 || FILE.test(url.pathname) || NO_CONTENT.test(url.pathname)) return true;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length > 8) return true;
  // A date archive (/2024/05/) and paths that repeat themselves (/a/b/a/b/a) are traps, not pages.
  if (/^\/\d{4}\/\d{1,2}(\/\d{1,2})?\/?$/.test(url.pathname)) return true;
  const counts = new Map<string, number>();
  for (const p of parts) { counts.set(p, (counts.get(p) ?? 0) + 1); if (counts.get(p)! >= 3) return true; }
  return false;
}

// Docs hosts put a note for AI agents above the title of their Markdown pages ("see llms.txt …"):
// words for agents, not visitors, and it hides the page's title. Quoted lines before the first heading
// that talk about agents, llms.txt or Markdown versions are dropped.
export function stripAgentNote(markdown: string): string {
  const m = markdown.match(/^(\s*(?:---[\s\S]*?---\s*)?)((?:>[^\n]*\n?)+)\s*(?=#\s)/);
  if (!m || !/llms\.txt|\bagents?\b|markdown versions?|\bLLMs?\b|\bMCP\b/i.test(m[2])) return markdown;
  return markdown.slice(0, m[1].length) + markdown.slice(m[0].length);
}

// Links in Markdown, made absolute against the page's address (images left out).
const LINK = /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
export function linksOf(markdown: string, base: string): string[] {
  const out: string[] = [];
  for (const m of markdown.matchAll(LINK)) {
    if (m[1]) continue;
    try { const url = new URL(m[3], base); if (/^https?:$/.test(url.protocol)) out.push(url.href); } catch { /* not an address */ }
  }
  return out;
}
// Relative links and images → absolute, so the page reads the same wherever it is placed.
export function absolutize(markdown: string, base: string): string {
  return markdown.replace(LINK, (m, bang: string, text: string, href: string) => {
    if (/^(#|[a-z][a-z0-9+.-]*:)/i.test(href)) return m;
    try { return `${bang}[${text}](${new URL(href, base).href})`; } catch { return m; }
  });
}

// Mostly links, to many other sites: a link farm (or a page of ads). Its links are not followed.
export function linkFarm(markdown: string, base: string): boolean {
  const host = new URL(base).hostname.replace(/^www\./, "");
  const links = linksOf(markdown, base);
  const outside = new Set(links.map(l => new URL(l).hostname.replace(/^www\./, "")).filter(h => h !== host));
  const text = markdown.replace(LINK, "").replace(/[#>*_`|-]/g, "").replace(/\s+/g, " ").trim().length;
  const linkText = [...markdown.matchAll(LINK)].reduce((n, m) => n + m[2].length, 0);
  return outside.size >= 25 && linkText > text * 0.6;
}

const slugOf = (url: string) => {
  const last = decodeURIComponent(new URL(url).pathname).split("/").filter(Boolean).pop() ?? "";
  const slug = last.replace(/\.(html?|md|markdown)$/i, "").normalize("NFC").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "page";
  // index / readme names would make the file stand for its folder.
  return /^(index|readme|_index|home)$/i.test(slug) ? `${slug}-page` : slug;
};

type Item = { url: string; key: string; depth: number; parent: string | null; wanted?: boolean };

export class SiteCrawl {
  readonly start: string;
  readonly options: Required<CrawlOptions>;
  readonly pages = new Map<string, CrawledPage>();
  readonly inScope: (url: URL) => boolean;
  private queue: Item[] = [];
  private seen = new Set<string>();
  private files = new Set<string>();
  private waiting = new Map<string, ((page: CrawledPage | null) => void)[]>();
  private listeners = new Set<(p: CrawlProgress) => void>();
  private active = 0;
  private count = 0;
  private bytes = 0;
  private began = 0;
  private stopped = false;
  private fastDone = false;
  private running = false;
  private resolveFast!: () => void;
  private resolveDone!: () => void;
  readonly fast: Promise<void>;
  readonly done: Promise<void>;
  error = "";

  constructor(start: string, private fetchPage: CrawlFetch, options: CrawlOptions = {}) {
    this.start = start;
    this.options = { ...CRAWL_DEFAULTS, ...options };
    this.inScope = scopeFor(start);
    this.fast = new Promise(r => { this.resolveFast = r; });
    this.done = new Promise(r => { this.resolveDone = r; });
  }

  get root(): CrawledPage | undefined { return [...this.pages.values()].find(p => p.depth === 0); }
  get queued() { return this.queue.length + this.active; }
  get size() { return this.count; }
  get phase(): CrawlProgress["phase"] { return this.stopped ? "stopped" : !this.fastDone ? "fast" : this.running ? "background" : "done"; }
  subscribe(fn: (p: CrawlProgress) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit() { const p: CrawlProgress = { phase: this.phase, pages: this.count, queued: this.queued, ...(this.error ? { error: this.error } : {}) }; for (const fn of this.listeners) fn(p); }

  // Starts reading. `fast` settles once the first two levels (or the fast limits) are in. When the
  // start page itself cannot be read there is no `root` and `error` says why.
  run(): Promise<void> {
    this.began = Date.now();
    this.enqueue(this.start, 0, null);
    void this.pump();
    return this.fast;
  }
  // Pages the site lists itself (llms.txt): read as the first link level.
  seed(urls: string[]) { const parent = pageKey(this.start); for (const url of urls.slice(0, this.options.maxPages)) this.enqueue(url, 1, parent); }
  stop() { this.stopped = true; this.queue = []; this.finishFast(); this.emit(); }

  // Reads one address now (a link the person clicked), ahead of the queue.
  async want(url: string): Promise<CrawledPage | null> {
    let parsed: URL;
    try { parsed = new URL(url); } catch { return null; }
    const key = pageKey(url);
    if (this.pages.has(key)) return this.pages.get(key)!;
    if (!this.inScope(parsed) || skipUrl(parsed) || this.stopped) return null;
    const known = this.queue.findIndex(i => i.key === key);
    const item = known >= 0 ? this.queue.splice(known, 1)[0] : { url, key, depth: 1, parent: this.root?.key ?? null };
    this.seen.add(key);
    this.queue.unshift({ ...item, wanted: true });
    const result = new Promise<CrawledPage | null>(r => this.waiting.set(key, [...(this.waiting.get(key) ?? []), r]));
    if (!this.running) void this.pump();
    return result;
  }

  private enqueue(url: string, depth: number, parent: string | null) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { return; }
    parsed.hash = "";
    const key = pageKey(parsed.href);
    if (this.seen.has(key) || depth > this.options.maxDepth || (depth > 0 && (!this.inScope(parsed) || skipUrl(parsed)))) return;
    this.seen.add(key);
    this.queue.push({ url: parsed.href, key, depth, parent });
  }

  private full() { return this.count + this.active >= this.options.maxPages || this.bytes >= this.options.maxBytes; }
  private next(): Item | undefined {
    if (!this.queue.length) return undefined;
    const wanted = this.queue.findIndex(i => i.wanted);
    if (wanted >= 0) return this.queue.splice(wanted, 1)[0];
    if (this.full()) return undefined;
    let best = 0;
    for (let i = 1; i < this.queue.length; i++) if (this.queue[i].depth < this.queue[best].depth) best = i;
    return this.queue.splice(best, 1)[0];
  }

  private finishFast() { if (!this.fastDone) { this.fastDone = true; this.resolveFast(); } }
  private checkFast() {
    if (this.fastDone) return;
    const pending = this.queue.some(i => i.depth <= this.options.fastDepth) || this.active > 0;
    if (!pending || this.count >= this.options.fastPages || Date.now() - this.began > this.options.fastMs) { this.finishFast(); this.emit(); }
  }

  private async pump() {
    this.running = true;
    await Promise.all(Array.from({ length: this.options.concurrency }, (_, i) => this.worker(i)));
    this.running = false;
    this.finishFast();
    // Anyone still waiting on a page that will not come gets an answer.
    for (const [key, list] of this.waiting) { list.forEach(r => r(this.pages.get(key) ?? null)); }
    this.waiting.clear();
    if (this.queue.length === 0 || this.full() || this.stopped) this.resolveDone();
    this.emit();
  }

  private async worker(index: number) {
    for (;;) {
      if (this.stopped) return;
      // In the background fewer requests run at once: the site is read politely.
      if (this.fastDone && index >= 2 && !this.queue.some(i => i.wanted)) return;
      const item = this.next();
      if (!item) {
        if (this.active === 0) return;
        await new Promise(r => setTimeout(r, 60));
        continue;
      }
      this.active++;
      try { await this.read(item); }
      finally {
        this.active--;
        const list = this.waiting.get(item.key);
        if (list) { this.waiting.delete(item.key); list.forEach(r => r(this.pages.get(item.key) ?? null)); }
        this.checkFast();
        this.emit();
      }
    }
  }

  private async read(item: Item) {
    let got: Awaited<ReturnType<CrawlFetch>> = null;
    for (let attempt = 0; attempt < 2 && !got; attempt++) {
      try { got = await this.fetchPage(item.url, item.depth > 0); }
      catch (e) {
        const code = e instanceof Error ? e.message : "";
        if (item.depth === 0) { this.error = code || "fetch_failed"; this.stopped = true; this.queue = []; this.finishFastWith(code); return; }
        // Asked to slow down: wait once, then leave the rest for another time.
        if (code === "rate_limited" && attempt === 0) { await new Promise(r => setTimeout(r, 4000)); continue; }
        if (code === "rate_limited") { this.error = code; this.queue = []; }
        return;
      }
    }
    if (!got) { if (item.depth === 0) { this.error = "not_found"; this.stopped = true; this.finishFastWith("not_found"); } return; }
    const text = absolutize(stripAgentNote(got.markdown), got.url);
    this.bytes += text.length;
    // A page with almost no words (a redirect stub, an empty listing) does not become a page.
    if (item.depth > 0 && text.replace(/^---[\s\S]*?---/, "").replace(/[#>*_`\s-]/g, "").length < 40) return;
    // The address the content really came from counts as seen too (a redirect, a raw file).
    const finalKey = pageKey(got.url);
    if (finalKey !== item.key) { if (this.pages.has(finalKey)) return; this.seen.add(finalKey); }
    const parentPage = item.parent ? this.pages.get(item.parent) : undefined;
    const folder = parentPage && parentPage.depth > 0 ? parentPage.file.replace(/\.md$/, "") : "";
    let file = item.depth === 0 ? "index.md" : `${folder ? `${folder}/` : ""}${slugOf(got.url)}.md`;
    for (let i = 2; this.files.has(file.toLowerCase()); i++) file = file.replace(/(-\d+)?\.md$/, `-${i}.md`);
    this.files.add(file.toLowerCase());
    const farm = linkFarm(text, got.url);
    const page: CrawledPage = { key: item.key, url: got.url, file, text, depth: item.depth, parent: parentPage ? parentPage.key : null, farm };
    this.pages.set(item.key, page);
    this.count++;
    if (finalKey !== item.key) this.pages.set(finalKey, page);
    if (farm || item.depth >= this.options.maxDepth) return;
    for (const link of linksOf(text, got.url).slice(0, this.options.linksPerPage * 3).filter(l => { try { return this.inScope(new URL(l)); } catch { return false; } }).slice(0, this.options.linksPerPage)) this.enqueue(link, item.depth + 1, item.key);
  }
  private finishFastWith(code: string) { this.error = code; this.fastDone = true; this.resolveFast(); }

  // Unique pages (a page kept under two addresses counts once), in the order they were read.
  list(): CrawledPage[] { return [...new Set(this.pages.values())]; }
}

// What has been read so far → one document source: links between read pages become page links
// (so they turn into menus and in-site links), links to pages not read yet stay as addresses.
export function crawlSource(crawl: SiteCrawl, label = ""): { source: DocSource; urls: Record<string, string> } {
  const pages = crawl.list();
  const byKey = new Map<string, CrawledPage>();
  for (const [key, page] of crawl.pages) byKey.set(key, page);
  const files: BundleFile[] = pages.map(page => ({
    path: page.file,
    text: page.text.replace(LINK, (m, bang: string, text: string, href: string) => {
      if (bang) return m;
      const target = /^https?:/i.test(href) ? byKey.get(pageKey(href)) : undefined;
      return target ? `[${text}](/${target.file.split("/").map(encodeURIComponent).join("/")})` : m;
    }),
  }));
  const source = readBundle(files, { kind: "url", label, root: "index.md", keepFolders: true });
  // A home page that links to many pages (a blog's post list) gets no menu of them: the posts stay
  // reachable from its cards; a handful of top-level pages make the menu.
  const top = source.pages[source.root]?.children ?? [];
  if (top.length > 7) for (const ref of top) source.pages[ref].meta = { ...source.pages[ref].meta, nav: source.pages[ref].meta.nav ?? "false" };
  const urls = Object.fromEntries(pages.map(p => [p.file, p.url]));
  return { source, urls };
}
