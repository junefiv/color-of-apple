import type { OwnerProof } from "./doc/ownership";
import { migrateLayoutDocument, validLayoutDocument, type LayoutDocument, type LayoutNode } from "./page-layout";
import type { DocSource, SourceKind } from "./doc/types";

// A site is several pages that share a header, a footer and the palette. Each page is an ordinary
// layout document, so the builder edits one page at a time exactly as before. Pages built from a
// document keep the source ref they came from, which is how a sync finds them again.
export type PageKind = "landing" | "doc" | "list" | "detail" | "custom";
// `origin` is the outside address a page was brought in from (a link clicked in the preview).
export type SitePage = { id: string; path: string; title: string; kind: PageKind; parent: string | null; nav: boolean; ref?: string; origin?: string; layout: LayoutDocument };
export type SiteSource = { kind: SourceKind; label: string; url?: string; token?: string; syncedAt: number;
  // Pasted Markdown, kept so a sync can start from the last version instead of an empty box.
  text?: string;
  // The document as last read: lets a section be redrawn in another shape without fetching again.
  snapshot?: DocSource;
  // Proof that the person owns the original (doc/ownership.ts): asked before the site is exported.
  owner?: OwnerProof };
export type SiteDocument = { version: 1; name: string; pages: SitePage[]; source?: SiteSource; description?: string };

export const pagePath = (path: string) => path === "/" ? "/" : `/${path.replace(/^\/+|\/+$/g, "")}`;
export const newPageId = () => `page-${crypto.randomUUID()}`;
export const singlePageSite = (layout: LayoutDocument, name = "내 사이트"): SiteDocument => ({ version: 1, name, pages: [{ id: newPageId(), path: "/", title: "홈", kind: "custom", parent: null, nav: false, layout }] });

const KINDS: PageKind[] = ["landing", "doc", "list", "detail", "custom"];
export function validSiteDocument(value: unknown): value is SiteDocument {
  if (!value || typeof value !== "object") return false;
  const site = value as SiteDocument;
  if (site.version !== 1 || typeof site.name !== "string" || !Array.isArray(site.pages) || !site.pages.length || site.pages.length > 120) return false;
  const ids = new Set<string>(), paths = new Set<string>();
  return site.pages.every(p => {
    if (!p || typeof p.id !== "string" || ids.has(p.id) || typeof p.path !== "string" || paths.has(p.path) || !/^\/[^\s?#]*$/.test(p.path) || p.path.length > 200) return false;
    ids.add(p.id); paths.add(p.path);
    return typeof p.title === "string" && p.title.length <= 200 && KINDS.includes(p.kind) && (p.parent === null || typeof p.parent === "string") && typeof p.nav === "boolean"
      && (p.ref === undefined || typeof p.ref === "string") && (p.origin === undefined || (typeof p.origin === "string" && p.origin.length <= 1000)) && validLayoutDocument(p.layout);
  }) && site.pages.every(p => p.parent === null || ids.has(p.parent));
}
export function migrateSite(site: SiteDocument): SiteDocument {
  return { ...site, pages: site.pages.map(p => ({ ...p, layout: migrateLayoutDocument(p.layout) })) };
}

// Header and footer are shared: an edit to either on one page is copied to every page, keeping
// each page's own node ids. A page that has none gets none added.
export function shareChrome(site: SiteDocument, fromPage: string): SiteDocument {
  const source = site.pages.find(p => p.id === fromPage);
  if (!source || site.pages.length < 2) return site;
  const pick = (kind: "header" | "footer") => source.layout.nodes.find(n => n.kind === kind);
  const header = pick("header"), footer = pick("footer");
  if (!header && !footer) return site;
  let changed = false;
  const pages = site.pages.map(p => {
    if (p.id === fromPage) return p;
    const nodes = p.layout.nodes.map(n => {
      const from = n.kind === "header" ? header : n.kind === "footer" ? footer : undefined;
      if (!from) return n;
      const next: LayoutNode = { ...from, id: n.id, children: n.children };
      if (JSON.stringify(next) === JSON.stringify(n)) return n;
      changed = true; return next;
    });
    return changed ? { ...p, layout: { ...p.layout, nodes, menu: source.layout.menu, page: source.layout.page } } : p;
  });
  return changed ? { ...site, pages } : site;
}

// Page tree order for lists: parents first, children right after.
export function orderedPages(site: SiteDocument): { page: SitePage; depth: number }[] {
  const out: { page: SitePage; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => { for (const p of site.pages.filter(x => x.parent === parent)) { out.push({ page: p, depth }); walk(p.id, depth + 1); } };
  walk(null, 0);
  for (const p of site.pages) if (!out.some(o => o.page === p)) out.push({ page: p, depth: 0 });
  return out;
}

// Relative link from one page to another, for exported folders that also open from disk.
export function relativeHref(from: string, to: string): string {
  if (/^(#|https?:|mailto:|tel:)/.test(to)) return to;
  const [path, hash = ""] = to.split("#");
  const a = pagePath(from).split("/").filter(Boolean), b = pagePath(path || from).split("/").filter(Boolean);
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rel = [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/");
  return `${rel ? `${rel}/` : "./"}index.html${hash ? `#${hash}` : ""}`;
}

// Changes a page's address and every link in the site that pointed at it (layer links and links
// inside Markdown), including links to its sub-pages.
export function movePage(site: SiteDocument, id: string, rawPath: string): SiteDocument {
  const page = site.pages.find(p => p.id === id);
  if (!page || page.path === "/") return site;
  const clean = rawPath.trim().replace(/^\/+|\/+$/g, "").split("/").map(part => part.normalize("NFC").replace(/[\s_]+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "").replace(/-+/g, "-").replace(/^-|-$/g, "")).filter(Boolean).join("/");
  if (!clean) return site;
  let next = pagePath(clean);
  for (let i = 2; site.pages.some(p => p.id !== id && p.path === next); i++) next = pagePath(`${clean}-${i}`);
  const from = page.path;
  if (next === from) return site;
  const swap = (href: string) => href === from || href.startsWith(`${from}/`) || href.startsWith(`${from}#`) ? next + href.slice(from.length) : href;
  const fixMd = (md: string) => md.replace(/\]\((\/[^)\s]*)\)/g, (_, href: string) => `](${swap(href)})`);
  const fixNode = (n: LayoutNode): LayoutNode => {
    let out = n;
    if (n.links) out = { ...out, links: Object.fromEntries(Object.entries(n.links).map(([k, v]) => [k, swap(v)])) };
    if (n.block && typeof n.block.md === "string") out = { ...out, block: { ...n.block, md: fixMd(n.block.md) } };
    return n.children.length ? { ...out, children: n.children.map(fixNode) } : out;
  };
  return { ...site, pages: site.pages.map(p => ({ ...p, path: p.path === from || p.path.startsWith(`${from}/`) ? next + p.path.slice(from.length) : p.path, layout: { ...p.layout, nodes: p.layout.nodes.map(fixNode) } })) };
}

// A new page under `parent` with the site's shared header and footer and nothing between them.
export function addPage(site: SiteDocument, parent: string | null, from: LayoutDocument): { site: SiteDocument; page: SitePage } {
  const base = parent ? site.pages.find(p => p.id === parent)?.path ?? "/" : "/";
  let n = site.pages.length + 1, path = pagePath(`${base === "/" ? "" : base}/page-${n}`);
  while (site.pages.some(p => p.path === path)) path = pagePath(`${base === "/" ? "" : base}/page-${++n}`);
  const chrome = from.nodes.filter(x => x.kind === "header" || x.kind === "footer").map(x => ({ ...x, id: `${x.kind}-${crypto.randomUUID()}` }));
  const page: SitePage = { id: newPageId(), path, title: `새 페이지 ${n}`, kind: "custom", parent, nav: false, layout: { ...from, nodes: chrome } };
  return { site: { ...site, pages: [...site.pages, page] }, page };
}

export function removePage(site: SiteDocument, id: string): SiteDocument {
  const gone = new Set<string>([id]);
  for (let grew = true; grew;) { grew = false; for (const p of site.pages) if (p.parent && gone.has(p.parent) && !gone.has(p.id)) { gone.add(p.id); grew = true; } }
  const pages = site.pages.filter(p => !gone.has(p.id) || p.path === "/");
  return pages.length ? { ...site, pages } : site;
}

// Keeps the header menu in step with a page's "메뉴에 보이기" switch and title: the menu item that
// links to the page is added, renamed or removed on every page's header (submenu keys shift along).
export function syncNavMenu(site: SiteDocument, pageId: string): SiteDocument {
  const page = site.pages.find(p => p.id === pageId);
  if (!page || page.path === "/") return site;
  const fixHeader = (n: LayoutNode): LayoutNode => {
    if (n.kind !== "header" || !n.header) return n;
    const links = { ...n.links };
    const items = [...n.header.items];
    const at = items.findIndex((_, i) => links[`menu:${i}`] === page.path);
    if (page.nav && at >= 0) items[at] = { ...items[at], label: page.title.slice(0, 40) || items[at].label };
    else if (page.nav && items.length < 8) { links[`menu:${items.length}`] = page.path; items.push({ label: page.title.slice(0, 40) || "새 페이지", children: [] }); }
    else if (!page.nav && at >= 0) {
      items.splice(at, 1);
      for (const key of Object.keys(links)) {
        const m = key.match(/^menu:(\d+)(:\d+)?$/);
        if (!m) continue;
        const i = Number(m[1]);
        if (i === at) delete links[key];
        else if (i > at) { links[`menu:${i - 1}${m[2] ?? ""}`] = links[key]; delete links[key]; }
      }
    } else return n;
    return { ...n, header: { ...n.header, items }, links };
  };
  return { ...site, pages: site.pages.map(p => ({ ...p, layout: { ...p.layout, nodes: p.layout.nodes.map(fixHeader) } })) };
}

// Every link a layer holds (part links and links inside Markdown), mapped through `fn`.
export function mapNodeHrefs(node: LayoutNode, fn: (href: string) => string): LayoutNode {
  let out = node;
  if (node.links) out = { ...out, links: Object.fromEntries(Object.entries(node.links).map(([k, v]) => [k, fn(v)])) };
  if (node.block && typeof node.block.md === "string") out = { ...out, block: { ...node.block, md: node.block.md.replace(/\]\(([^)\s]+)\)/g, (m, href: string) => `](${fn(href)})`) } };
  if (node.details) out = { ...out, details: Object.fromEntries(Object.entries(node.details).map(([k, md]) => [k, md.replace(/\]\(([^)\s]+)\)/g, (m, href: string) => `](${fn(href)})`)])) };
  return node.children.length ? { ...out, children: node.children.map(child => mapNodeHrefs(child, fn)) } : out;
}

export const sameAddress = (a: string, b: string) => {
  // Also the same: encoded and plain letters (%ED%95%9C = 한), and a page's .md / .html / index form.
  const decode = (u: string) => { try { return decodeURI(u); } catch { return u; } };
  const norm = (u: string) => decode(u.trim().replace(/#.*$/, "").replace(/\?.*$/, "")).replace(/\/index\.(html?|md)$/i, "").replace(/\.(html?|md|markdown)$/i, "").replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();
  return norm(a) === norm(b);
};

// Brings pages built from a linked address into the site: they live under one new top-level path,
// wear this site's header and footer (and so its palette), keep links among themselves, and every
// link in the site that pointed at `origin` now opens the new page instead of leaving the site.
export function adoptPages(site: SiteDocument, built: SiteDocument, origin: string, chromeFrom: LayoutDocument): { site: SiteDocument; page: SitePage } {
  const root = built.pages.find(p => p.path === "/") ?? built.pages[0];
  const taken = new Set(site.pages.map(p => p.path.split("/")[1]).filter(Boolean));
  const base = (root.title || "page").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 40) || "page";
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  const move = (path: string) => path === "/" ? `/${slug}` : `/${slug}${path}`;
  const inside = (href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return href;
    const [path, hash] = href.split("#");
    return `${move(path || "/")}${hash !== undefined ? `#${hash}` : ""}`;
  };
  const chrome = (kind: "header" | "footer") => chromeFrom.nodes.filter(n => n.kind === kind).map(n => ({ ...n, id: `${kind}-${crypto.randomUUID()}` }));
  const ids = new Map(built.pages.map(p => [p.id, newPageId()]));
  const pages: SitePage[] = built.pages.map(p => ({
    id: ids.get(p.id)!, path: move(p.path), title: p.title, kind: p.kind, parent: p.parent ? ids.get(p.parent) ?? null : null, nav: false,
    ...(p === root ? { origin } : {}),
    layout: { ...chromeFrom, nodes: [...chrome("header"), ...p.layout.nodes.filter(n => n.kind !== "header" && n.kind !== "footer").map(n => mapNodeHrefs(n, inside)), ...chrome("footer")] },
  }));
  const target = move("/");
  const rewired = site.pages.map(p => ({ ...p, layout: { ...p.layout, nodes: p.layout.nodes.map(n => mapNodeHrefs(n, href => sameAddress(href, origin) ? target : href)) } }));
  return { site: { ...site, pages: [...rewired, ...pages] }, page: pages.find(p => p.path === target)! };
}

// Pages a background crawl read after the site was shown: added without touching the pages already
// there (the person may be editing them). New pages wear the home page's header and footer, sit under
// the page they were found from, and links to their addresses anywhere in the site now open them.
export function addCrawledPages(site: SiteDocument, built: SiteDocument): { site: SiteDocument; added: SitePage[] } {
  const have = new Map(site.pages.filter(p => p.ref).map(p => [p.ref!, p]));
  const fresh = built.pages.filter(p => p.ref && !have.has(p.ref));
  if (!fresh.length) return { site, added: [] };
  const home = site.pages.find(p => p.path === "/") ?? site.pages[0];
  const builtById = new Map(built.pages.map(p => [p.id, p]));
  const builtByPath = new Map(built.pages.map(p => [p.path, p]));
  const taken = new Set(site.pages.map(p => p.path));
  const placed = new Map<string, { id: string; path: string }>();
  for (const p of fresh) {
    let path = p.path;
    for (let i = 2; taken.has(path); i++) path = `${p.path}-${i}`;
    taken.add(path);
    placed.set(p.ref!, { id: newPageId(), path });
  }
  const where = (ref: string | undefined) => ref ? placed.get(ref) ?? (have.get(ref) && { id: have.get(ref)!.id, path: have.get(ref)!.path }) : undefined;
  // Paths in the new build → the same pages' paths in this site (the person may have renamed some).
  const toSite = (href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return href;
    const [path, hash] = href.split("#");
    const target = where(builtByPath.get(path || "/")?.ref)?.path;
    return target ? `${target}${hash !== undefined ? `#${hash}` : ""}` : href;
  };
  const chrome = (kind: "header" | "footer") => home.layout.nodes.filter(n => n.kind === kind).map(n => ({ ...n, id: `${kind}-${crypto.randomUUID()}` }));
  const added: SitePage[] = fresh.map(p => ({
    id: placed.get(p.ref!)!.id, path: placed.get(p.ref!)!.path, title: p.title, kind: p.kind,
    parent: where(p.parent ? builtById.get(p.parent)?.ref : undefined)?.id ?? home.id, nav: false, ref: p.ref, ...(p.origin ? { origin: p.origin } : {}),
    layout: { ...home.layout, nodes: [...chrome("header"), ...p.layout.nodes.filter(n => n.kind !== "header" && n.kind !== "footer").map(n => mapNodeHrefs(n, toSite)), ...chrome("footer")] },
  }));
  const origins = added.filter(p => p.origin).map(p => [p.origin!, p.path] as const);
  const rewire = (href: string) => /^https?:/i.test(href) ? origins.find(([origin]) => sameAddress(href, origin))?.[1] ?? href : href;
  const pages = [...site.pages, ...added].map(p => ({ ...p, layout: { ...p.layout, nodes: p.layout.nodes.map(n => mapNodeHrefs(n, rewire)) } }));
  return { site: { ...site, pages }, added: pages.slice(site.pages.length) };
}
