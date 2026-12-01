import { parseMarkdown, decodeHref } from "./markdown";
import { emphOf, hashId, type BlockOf, type DbRow, type DbView, type DocBlock, type DocPage, type DocSource, type SourceKind } from "./types";

// A folder of Markdown files (a zip, an Obsidian vault, a docs repo, Notion's "Markdown & CSV" export)
// → one DocSource. Folders become the page tree: `A.md` + folder `A/` (Notion) and `A/index.md` or
// `A/README.md` (docs sites) both make A the parent of what is inside. Images inside the bundle are
// left as `bundle:<path>` so the caller can shrink and inline the ones actually used.
export type BundleFile = { path: string; text: string };
export const BUNDLE_IMAGE = "bundle:";

const NOTION_ID = /[ _-]?[0-9a-f]{32}$/i;
const ORDER_PREFIX = /^(\d{1,3})[ ._-]+/;
const dirOf = (p: string) => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
const baseOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const stem = (p: string) => baseOf(p).replace(/\.(md|markdown|mdx|csv)$/i, "");
export const cleanName = (name: string) => name.replace(NOTION_ID, "").replace(ORDER_PREFIX, "").replace(/[-_]+/g, " ").trim() || name;
const isIndex = (p: string) => /^(index|readme|_index|home)\.(md|markdown|mdx)$/i.test(baseOf(p));
const isMd = (p: string) => /\.(md|markdown|mdx)$/i.test(p);

export function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop(); else parts.push(part);
  }
  return parts.join("/");
}
const resolve = (from: string, href: string) => href.startsWith("/") ? normalizePath(decodeHref(href)) : normalizePath(`${dirOf(from)}/${decodeHref(href)}`);

// Strips a single wrapping folder (zips usually hold one) and OS junk.
function tidy(files: BundleFile[], keepFolders = false): BundleFile[] {
  const kept = files.map(f => ({ ...f, path: normalizePath(f.path) })).filter(f => f.path && !/(^|\/)(__MACOSX|\.git|\.obsidian|node_modules|\.trash)(\/|$)/.test(f.path) && !baseOf(f.path).startsWith("."));
  const tops = new Set(kept.map(f => f.path.split("/")[0]));
  if (!keepFolders && tops.size === 1 && kept.every(f => f.path.includes("/"))) { const top = [...tops][0]; return kept.map(f => ({ ...f, path: f.path.slice(top.length + 1) })); }
  return kept;
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) { if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; continue; }
    if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}

// `root` forces the first page (a GitHub start file); `external` gives an address for links to files
// the bundle does not hold (else they become plain text); `keepFolders` keeps paths as given.
export function readBundle(input: BundleFile[], options: { kind?: SourceKind; label?: string; images?: Set<string>; root?: string; external?: (path: string) => string; keepFolders?: boolean } = {}): DocSource {
  const files = tidy(input, options.keepFolders);
  const byPath = new Map(files.map(f => [f.path, f]));
  const mdFiles = files.filter(f => isMd(f.path));
  const pages: Record<string, DocPage> = {};
  const order = new Map<string, number>();
  const usedImages = options.images ?? new Set<string>();

  // The page that stands for a folder: D/index.md, D/README.md, or a sibling D.md (Notion).
  const folderPage = (dir: string): string | undefined => {
    if (!dir) return undefined;
    const inside = mdFiles.find(f => dirOf(f.path) === dir && isIndex(f.path));
    if (inside) return inside.path;
    const sibling = mdFiles.find(f => normalizePath(f.path.replace(/\.(md|markdown|mdx)$/i, "")) === dir);
    return sibling?.path;
  };
  const parentOf = (path: string): string | undefined => {
    if (isIndex(path) && !dirOf(path)) return undefined;
    // An index file stands for its folder, so its parent is found from the folder above.
    for (let dir = isIndex(path) ? dirOf(dirOf(path)) : dirOf(path); ; dir = dirOf(dir)) {
      const page = folderPage(dir);
      if (page && page !== path) return page;
      if (!dir) return undefined;
    }
  };

  const fixImages = (blocks: DocBlock[], from: string): DocBlock[] => blocks.map(b => {
    if (b.type === "image" && !/^(https?:|data:)/i.test(b.src)) {
      const path = resolve(from, b.src);
      if (byPath.has(path) || /\.(png|jpe?g|gif|webp|svg)$/i.test(path)) { usedImages.add(path); return { ...b, src: BUNDLE_IMAGE + path }; }
      return b;
    }
    if (b.type === "page") return { ...b, ref: resolve(from, b.ref) };
    if (b.type === "paragraph") {
      // Notion links a database as a lone link to its CSV export.
      const only = b.links.length === 1 && b.links[0].text === b.text ? b.links[0] : null;
      if (only && /\.csv$/i.test(decodeHref(only.href)) && !/^[a-z]+:/i.test(only.href)) return database(resolve(from, only.href), only.text);
      return { ...b, md: b.md.replace(/\]\(([^)\s]+\.(?:md|markdown|mdx))\)/gi, (m, href: string) => /^[a-z]+:/i.test(href) ? m : `](page:${resolve(from, href)})`) };
    }
    if (b.type === "callout" || b.type === "toggle") return { ...b, children: fixImages(b.children, from) };
    if (b.type === "columns") return { ...b, columns: b.columns.map(c => fixImages(c, from)) };
    if (b.type === "list") return { ...b, items: b.items.map(i => ({ ...i, md: i.md.replace(/\]\(([^)\s]+\.(?:md|markdown|mdx))\)/gi, (m, href: string) => /^[a-z]+:/i.test(href) ? m : `](page:${resolve(from, href)})`), children: fixImages(i.children, from) })) };
    return b;
  });

  const database = (csvPath: string, title: string): BlockOf<"database"> => {
    const csv = byPath.get(csvPath) ?? byPath.get(csvPath.replace(/\.csv$/i, "_all.csv"));
    const rows = csv ? csvRows(csv.text) : [];
    const columns = rows[0] ?? [];
    const folder = csvPath.replace(/\.csv$/i, "");
    const rowPages = mdFiles.filter(f => dirOf(f.path) === folder);
    const dbRows: DbRow[] = rows.slice(1).map(cells => {
      const name = cells[0] ?? "";
      const page = rowPages.find(f => cleanName(stem(f.path)) === name.trim()) ?? rowPages.find(f => stem(f.path).startsWith(name.trim()));
      return { ref: page?.path ?? `${folder}/${name}`, title: name, props: Object.fromEntries(columns.slice(1).map((c, i) => [c, cells[i + 1] ?? ""])), cover: "" };
    });
    const view: DbView = columns.some(c => /date|날짜|일자/i.test(c)) ? "list" : "table";
    return { type: "database", ref: csvPath, title: cleanName(title || stem(csvPath)), view, columns, rows: dbRows };
  };

  for (const file of mdFiles) {
    const { meta, blocks: raw } = parseMarkdown(file.text);
    let blocks = fixImages(raw, file.path);
    // The first H1 is the page title.
    let title = meta.title ?? "", titleEm = "";
    // A logo or badges may come first (READMEs), so only images and dividers may precede it.
    const h1 = blocks.findIndex(b => b.type === "heading" && b.depth === 1);
    if (h1 >= 0 && blocks.slice(0, h1).every(b => b.type === "image" || b.type === "divider")) {
      const head = blocks[h1] as BlockOf<"heading">;
      if (!title) { title = head.text; if (head.md && emphOf(head.md).includes("**")) titleEm = emphOf(head.md); }
      blocks = [...blocks.slice(0, h1), ...blocks.slice(h1 + 1)];
    }
    title ||= cleanName(isIndex(file.path) ? baseOf(dirOf(file.path)) || options.label || "홈" : stem(file.path));
    // Notion database rows start with "Property: value" lines.
    if (blocks[0]?.type === "paragraph") {
      const lines = blocks[0].text.split("\n");
      if (lines.length && lines.every(l => /^[^:\n]{1,40}:\s.*$/.test(l)) && dirOf(file.path) && files.some(f => f.path === `${dirOf(file.path)}.csv` || f.path === `${dirOf(file.path)}_all.csv`)) {
        for (const l of lines) { const i = l.indexOf(":"); meta[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
        blocks = blocks.slice(1);
      }
    }
    const cover = meta.cover || meta.image || meta.banner || "";
    pages[file.path] = { ref: file.path, title, ...(titleEm ? { titleEm } : {}), icon: meta.icon ?? "", cover: cover && !/^(https?:|data:)/.test(cover) ? (usedImages.add(resolve(file.path, cover)), BUNDLE_IMAGE + resolve(file.path, cover)) : cover, meta, blocks, children: [] };
    const explicit = Number(meta.order ?? meta.nav_order ?? meta.weight ?? meta.sidebar_position);
    const prefix = Number(baseOf(isIndex(file.path) ? dirOf(file.path) : file.path).match(ORDER_PREFIX)?.[1]);
    order.set(file.path, Number.isFinite(explicit) ? explicit : Number.isFinite(prefix) ? prefix : 1000);
  }

  // Root: a top-level index/README, else the only top-level file, else a synthetic home.
  const top = mdFiles.filter(f => !dirOf(f.path));
  let root = options.root && pages[options.root] ? options.root : top.find(f => isIndex(f.path))?.path ?? (top.length === 1 ? top[0].path : "");
  if (!root) {
    root = "__home__";
    pages[root] = { ref: root, title: options.label || "홈", icon: "", cover: "", meta: {}, blocks: [], children: [] };
  }
  // A page titled like the home page (a translated README) is told apart by its file name.
  for (const page of Object.values(pages)) if (page.ref !== root && pages[root] && page.title === pages[root].title) page.title = `${page.title} (${cleanName(stem(page.ref))})`;
  // Rows of a database stay children of the database's page, not of the folder chain.
  const dbRowRefs = new Set(Object.values(pages).flatMap(p => p.blocks.flatMap(b => b.type === "database" ? b.rows.map(r => r.ref) : [])));
  for (const page of Object.values(pages)) {
    if (page.ref === root) continue;
    const parent = (dbRowRefs.has(page.ref) ? Object.values(pages).find(p => p.blocks.some(b => b.type === "database" && b.rows.some(r => r.ref === page.ref)))?.ref : parentOf(page.ref)) ?? root;
    pages[parent === page.ref ? root : parent].children.push(page.ref);
  }
  // Children follow explicit order, then the order the parent links them in, then name.
  for (const page of Object.values(pages)) {
    // Links in reading order: lone page links, database rows, and links inside sentences and lists.
    const inline = (md: string) => [...md.matchAll(/\]\(page:([^)\s]+)\)/g)].map(m => m[1]);
    const linked = page.blocks.flatMap(function refs(b): string[] { return b.type === "page" ? [b.ref] : b.type === "database" ? b.rows.map(r => r.ref) : b.type === "paragraph" ? inline(b.md) : b.type === "list" ? b.items.flatMap(it => [...inline(it.md), ...it.children.flatMap(refs)]) : b.type === "callout" ? [...inline(b.md), ...b.children.flatMap(refs)] : b.type === "toggle" ? b.children.flatMap(refs) : b.type === "columns" ? b.columns.flat().flatMap(refs) : []; });
    page.children.sort((a, b) => (order.get(a) ?? 1000) - (order.get(b) ?? 1000) || (linked.indexOf(a) + 1 || 1e6) - (linked.indexOf(b) + 1 || 1e6) || pages[a].title.localeCompare(pages[b].title, "ko"));
    // Page links that point at no page in the bundle (a moved file, a file not fetched) leave the tree:
    // they link to `external` when given, else they are kept as text.
    page.blocks = page.blocks.map((b): DocBlock => {
      if (b.type !== "page") return b;
      if (pages[b.ref]) return { ...b, title: b.title || pages[b.ref].title, icon: pages[b.ref].icon };
      const href = options.external?.(b.ref);
      const title = b.title || cleanName(stem(b.ref));
      return href ? { type: "paragraph", text: title, md: `[${title}](${href})`, links: [{ text: title, href }] } : { type: "paragraph", text: title, md: title, links: [] };
    });
    const fixMd = (md: string) => md
      .replace(/\[([^\]]*)\]\(page:([^)\s]+)\)/g, (m, text: string, ref: string) => pages[ref] ? m : options.external ? `[${text}](${options.external(ref)})` : text)
      // Other relative links (source files, folders) point at the source's own address when it has one.
      .replace(/(!?)\[([^\]]*)\]\((?!page:|bundle:|[a-z][a-z0-9+.-]*:|#|\/\/)([^)\s]+)\)/gi, (m, bang: string, text: string, href: string) => bang || !options.external ? m : `[${text}](${options.external(resolve(page.ref, href))})`);
    const fixAll = (list: DocBlock[]): DocBlock[] => list.map(b => b.type === "paragraph" ? { ...b, md: fixMd(b.md) } : b.type === "list" ? { ...b, items: b.items.map(i => ({ ...i, md: fixMd(i.md), children: fixAll(i.children) })) }
      : b.type === "callout" ? { ...b, md: fixMd(b.md), children: fixAll(b.children) } : b.type === "toggle" ? { ...b, children: fixAll(b.children) } : b.type === "columns" ? { ...b, columns: b.columns.map(fixAll) } : b);
    page.blocks = fixAll(page.blocks);
  }
  // A synthetic home lists its pages so it is never empty.
  if (root === "__home__") pages[root].blocks = pages[root].children.map(ref => ({ type: "page", ref, title: pages[ref].title, icon: pages[ref].icon }));
  return { kind: options.kind ?? "zip", label: options.label || pages[root].title, root, pages };
}

// One pasted or fetched Markdown document.
export function readSingle(text: string, kind: SourceKind = "markdown", label = ""): DocSource {
  const source = readBundle([{ path: "index.md", text }], { kind, label });
  return source;
}

export const sectionSid = (pageRef: string, index: number, title: string) => hashId(`${pageRef}|${index}|${title}`);
