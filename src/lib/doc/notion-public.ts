import { NotionError, notionPageId, notionToSource, type RawNotionBlock, type RawNotionPage } from "./notion";
import type { DocSource } from "./types";

// A Notion page that is published to the web ("공유 → 웹에 게시", a notion.site address) can be read
// without a token: Notion's own page loader serves it to any visitor. Its records are turned into the
// shape of the official API here, so `notionToSource` lays both out the same way. This loader is not a
// public, versioned API: when Notion changes it this reader can break, and the token path still works.
/* eslint-disable @typescript-eslint/no-explicit-any -- Notion's page records are read defensively. */
type Raw = any;
type Rich = [string, Raw[]?][];
type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const BASE = "https://www.notion.so/api/v3";
export const publicLimits = { pages: 60, depth: 4, rows: 60, blocks: 3000, chunks: 8 };

// A record is `{ value: {...} }` or, in newer answers, `{ value: { value: {...}, role } }`.
const valueOf = (record: Raw): Raw => {
  const v = record?.value;
  return v && typeof v.value === "object" && v.value?.id ? v.value : v;
};

export class PublicNotion {
  blocks = new Map<string, Raw>();
  collections = new Map<string, Raw>();
  views = new Map<string, Raw>();
  private calls = 0;
  constructor(private get: Fetcher) {}

  private async post(path: string, body: unknown): Promise<Raw> {
    if (++this.calls > 200) throw new NotionError("notion_failed", 502);
    const send = () => this.get(`${BASE}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let res = await send();
    // Notion asks to slow down: one more try after a pause.
    if (res.status === 429) { await new Promise(r => setTimeout(r, 2500)); res = await send(); }
    if (res.status === 429) throw new NotionError("notion_rate_limited", 429);
    if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) throw new NotionError("notion_private", 403);
    if (!res.ok) throw new NotionError("notion_failed", 502);
    try { return await res.json(); } catch { throw new NotionError("notion_failed", 502); }
  }
  private take(recordMap: Raw) {
    for (const [id, r] of Object.entries(recordMap?.block ?? {})) { const v = valueOf(r); if (v?.id && v.alive !== false) this.blocks.set(id, v); }
    for (const [id, r] of Object.entries(recordMap?.collection ?? {})) { const v = valueOf(r); if (v?.id) this.collections.set(id, v); }
    for (const [id, r] of Object.entries(recordMap?.collection_view ?? {})) { const v = valueOf(r); if (v?.id) this.views.set(id, v); }
  }

  async loadPage(id: string) {
    let cursor: Raw = { stack: [] };
    for (let chunk = 0; chunk < publicLimits.chunks; chunk++) {
      const data = await this.post("loadPageChunk", { pageId: id, limit: 100, cursor, chunkNumber: chunk, verticalColumns: false });
      this.take(data.recordMap);
      cursor = data.cursor;
      if (!cursor?.stack?.length) break;
    }
    // Blocks named in `content` that the chunks left out are asked for by id.
    for (let round = 0; round < 3; round++) {
      const missing = [...this.descendants(id)].filter(b => !this.blocks.has(b)).slice(0, 300);
      if (!missing.length) break;
      for (let i = 0; i < missing.length; i += 100) {
        const data = await this.post("syncRecordValues", { requests: missing.slice(i, i + 100).map(b => ({ pointer: { table: "block", id: b }, version: -1 })) });
        this.take(data.recordMap);
      }
    }
    if (!this.blocks.get(id)) throw new NotionError("notion_private", 403);
  }
  // Ids under a page, down to (not into) child pages and databases.
  private descendants(id: string): Set<string> {
    const out = new Set<string>();
    const walk = (bid: string) => {
      const b = this.blocks.get(bid);
      for (const child of b?.content ?? []) {
        if (out.has(child)) continue;
        out.add(child);
        const c = this.blocks.get(child);
        if (c && c.type !== "page" && !String(c.type).startsWith("collection_view")) walk(child);
      }
      const ref = b?.format?.transclusion_reference_pointer?.id;
      if (ref && !out.has(ref)) { out.add(ref); walk(ref); }
    };
    walk(id);
    return out;
  }

  async queryCollection(block: Raw): Promise<{ meta: Raw; rows: Raw[] } | null> {
    const collectionId = block.collection_id ?? block.format?.collection_pointer?.id;
    const viewId = block.view_ids?.[0];
    if (!collectionId || !viewId) return null;
    const data = await this.post("queryCollection?src=initial_load", {
      collection: { id: collectionId }, collectionView: { id: viewId },
      loader: { type: "reducer", reducers: { collection_group_results: { type: "results", limit: publicLimits.rows } }, searchQuery: "", userTimeZone: "Asia/Seoul" },
    });
    this.take(data.recordMap);
    const collection = this.collections.get(collectionId);
    if (!collection) return null;
    const ids: string[] = data.result?.reducerResults?.collection_group_results?.blockIds ?? [];
    const schema: Record<string, Raw> = collection.schema ?? {};
    const officialType = (t: string) => t === "text" ? "rich_text" : t === "file" ? "files" : t === "person" ? "people" : t;
    const meta = { title: this.rich(collection.name), properties: Object.fromEntries(Object.values(schema).map(s => [s.name, { type: officialType(s.type) }])) };
    const rows = ids.map(id => this.blocks.get(id)).filter(Boolean).map((row: Raw) => ({
      id: row.id,
      cover: this.cover(row),
      properties: Object.fromEntries(Object.entries(schema).map(([key, s]) => {
        const value: Rich = row.properties?.[key] ?? [];
        if (s.type === "title") return [s.name, { type: "title", title: this.rich(value) }];
        return [s.name, { type: "rich_text", rich_text: [{ type: "text", plain_text: this.plainProp(s.type, value) }] }];
      })),
    }));
    return { meta, rows };
  }
  private plainProp(type: string, value: Rich): string {
    if (type === "checkbox") return value?.[0]?.[0] === "Yes" ? "✓" : "";
    const date = value?.flatMap(([, deco]) => deco ?? []).find(d => d[0] === "d")?.[1];
    if (type === "date" && date) return [date.start_date, date.end_date].filter(Boolean).join(" → ");
    return (value ?? []).map(([text, deco]) => (deco ?? []).some(d => d[0] === "p") ? this.titleOf((deco ?? []).find(d => d[0] === "p")![1]) : text === "‣" ? "" : text).join("");
  }

  titleOf(id: string): string { return this.blocks.get(id)?.properties?.title?.map((t: Raw) => t[0]).join("").trim() ?? ""; }

  // Notion's text runs → the official API's rich text.
  rich(value: Rich | undefined): Raw[] {
    return (value ?? []).flatMap(([text, decorations = []]) => {
      const annotations: Raw = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default" };
      let plain = text, href: string | null = null, type = "text";
      for (const d of decorations) {
        switch (d[0]) {
          case "b": annotations.bold = true; break;
          case "i": annotations.italic = true; break;
          case "s": annotations.strikethrough = true; break;
          case "_": annotations.underline = true; break;
          case "c": annotations.code = true; break;
          case "h": annotations.color = d[1]; break;
          case "a": href = d[1]; break;
          case "e": type = "equation"; plain = d[1]; break;
          case "p": plain = this.titleOf(d[1]) || "페이지"; href = `/${String(d[1]).replace(/-/g, "")}`; break;
          case "d": plain = d[1]?.start_date ?? ""; break;
          case "lm": plain = d[1]?.title || d[1]?.href || ""; href = d[1]?.href ?? null; break;
          case "u": case "eoi": case "m": plain = ""; break;
        }
      }
      if (!plain) return [];
      return [{ type, plain_text: plain, href, annotations, ...(href ? { text: { content: plain, link: { url: href } } } : {}) }];
    });
  }

  // Images uploaded to Notion load through its image proxy (it signs them on each request).
  image(src: string, blockId: string): string {
    if (!src) return "";
    if (src.startsWith("/")) return `https://www.notion.so${src}`;
    if (/^attachment:|secure\.notion-static\.com|prod-files-secure|amazonaws\.com/.test(src)) return `https://www.notion.so/image/${encodeURIComponent(src)}?table=block&id=${blockId}&cache=v2`;
    return /^https?:\/\//.test(src) ? src : "";
  }
  private cover(page: Raw): Raw {
    const url = this.image(page.format?.page_cover ?? "", page.id);
    return url ? { type: "external", external: { url } } : null;
  }
  private icon(page: Raw): Raw {
    const icon: string = page.format?.page_icon ?? "";
    return icon && !/^(https?:|\/)/.test(icon) ? { type: "emoji", emoji: icon } : null;
  }

  pageObject(page: Raw): Raw {
    return { id: page.id, properties: { title: { type: "title", title: this.rich(page.properties?.title) } }, icon: this.icon(page), cover: this.cover(page) };
  }

  // One block (and what is inside it) in the official API's shape.
  block(id: string, depth = 0): RawNotionBlock | null {
    const b = this.blocks.get(id);
    if (!b || depth > 12) return null;
    const p = b.properties ?? {}, f = b.format ?? {};
    const rich_text = this.rich(p.title);
    const kids = () => (b.content ?? []).map((c: string) => this.block(c, depth + 1)).filter(Boolean) as RawNotionBlock[];
    const node = (type: string, data: Raw, children?: RawNotionBlock[]): RawNotionBlock => ({ id: b.id, type, [type]: data, ...(children?.length ? { children, has_children: true } : {}) });
    const link = p.link?.[0]?.[0] ?? p.source?.[0]?.[0] ?? f.display_source ?? "";
    switch (b.type) {
      case "text": return node("paragraph", { rich_text }, kids());
      case "header": return node("heading_1", { rich_text });
      case "sub_header": return node("heading_2", { rich_text });
      case "sub_sub_header": return node("heading_3", { rich_text });
      case "bulleted_list": return node("bulleted_list_item", { rich_text }, kids());
      case "numbered_list": return node("numbered_list_item", { rich_text }, kids());
      case "to_do": return node("to_do", { rich_text, checked: p.checked?.[0]?.[0] === "Yes" }, kids());
      case "toggle": return node("toggle", { rich_text }, kids());
      case "quote": return node("quote", { rich_text }, kids());
      case "callout": return node("callout", { rich_text, icon: this.icon(b), color: f.block_color ?? "" }, kids());
      case "code": return node("code", { rich_text, language: String(p.language?.[0]?.[0] ?? "").toLowerCase() });
      case "equation": return node("equation", { expression: rich_text.map(r => r.plain_text).join("") });
      case "divider": return node("divider", {});
      case "image": { const url = this.image(f.display_source ?? p.source?.[0]?.[0] ?? "", b.id); return url ? node("image", { type: "external", external: { url }, caption: this.rich(p.caption) }) : null; }
      case "video": case "embed": case "bookmark": case "pdf": case "file": case "figma": case "maps": case "drive": case "gist": case "tweet": case "codepen": case "typeform": case "audio":
        return link ? node("bookmark", { url: link, caption: this.rich(p.caption ?? p.title) }) : null;
      case "table": {
        const order: string[] = f.table_block_column_order ?? [];
        const rows = (b.content ?? []).map((r: string) => this.blocks.get(r)).filter((r: Raw) => r?.type === "table_row")
          .map((r: Raw) => ({ id: r.id, type: "table_row", table_row: { cells: order.map(col => this.rich(r.properties?.[col])) } }));
        return node("table", { has_column_header: !!f.table_block_column_header }, rows);
      }
      case "column_list": return node("column_list", {}, kids());
      case "column": return node("column", {}, kids());
      case "transclusion_container": return node("synced_block", {}, kids());
      case "transclusion_reference": { const ref = f.transclusion_reference_pointer?.id; const inner = ref ? this.block(ref, depth + 1) : null; return inner ? node("synced_block", {}, inner.children ?? []) : null; }
      case "page": return node("child_page", { title: this.titleOf(b.id) });
      case "alias": { const target = f.alias_pointer?.id; return target ? node("link_to_page", { type: "page_id", page_id: target }) : null; }
      case "collection_view": case "collection_view_page": {
        const collection = this.collections.get(b.collection_id ?? f.collection_pointer?.id);
        return node("child_database", { title: (collection?.name ?? []).map((t: Raw) => t[0]).join("") });
      }
      default: return null;
    }
  }
}

// Root page and what it links to, breadth first, like the token reader (same limits idea).
export async function fetchPublicNotionSource(rootInput: string, get: Fetcher): Promise<DocSource> {
  const rootId = notionPageId(rootInput);
  if (!rootId) throw new NotionError("invalid_page");
  const notion = new PublicNotion(get);
  const result: RawNotionPage[] = [];
  const queue: { id: string; depth: number; row?: Raw }[] = [{ id: rootId, depth: 0 }];
  const done = new Set<string>();
  // One page: its blocks, its databases' rows, and the pages it leads to.
  const readOne = async ({ id, depth, row }: { id: string; depth: number; row?: Raw }) => {
    try { await notion.loadPage(id); }
    catch (error) { if (depth === 0) throw error; return; }
    const page = notion.blocks.get(id)!;
    const tree = (page.content ?? []).map((c: string) => notion.block(c)).filter(Boolean) as RawNotionBlock[];
    const databases: RawNotionPage["databases"] = {};
    const next: typeof queue = [];
    const visit = async (list: RawNotionBlock[]) => {
      for (const b of list) {
        if (b.type === "child_page" && depth < publicLimits.depth) next.push({ id: b.id, depth: depth + 1 });
        if (b.type === "link_to_page" && depth < publicLimits.depth) next.push({ id: b.link_to_page.page_id, depth: depth + 1 });
        if (b.type === "child_database") {
          const db = await notion.queryCollection(notion.blocks.get(b.id)).catch(() => null);
          if (db) {
            databases[b.id.replace(/-/g, "")] = db;
            if (depth < publicLimits.depth) for (const r of db.rows) next.push({ id: r.id, depth: depth + 1, row: r });
          }
        }
        if (b.children) await visit(b.children);
      }
    };
    await visit(tree);
    // A page that is itself a database (a full-page database) shows its rows.
    if (String(page.type).startsWith("collection_view")) {
      const db = await notion.queryCollection(page).catch(() => null);
      if (db) {
        tree.unshift({ id: page.id, type: "child_database", child_database: { title: "" } });
        databases[page.id.replace(/-/g, "")] = db;
        if (depth < publicLimits.depth) for (const r of db.rows) next.push({ id: r.id, depth: depth + 1, row: r });
      }
    }
    const own = notion.pageObject(page);
    result.push({ id, page: row ? { ...own, properties: row.properties, cover: row.cover ?? own.cover } : own, blocks: tree, databases });
    queue.push(...next);
  };
  // Pages load four at a time, level by level; reading order is kept by the tree, not by arrival.
  while (queue.length && result.length < publicLimits.pages && notion.blocks.size < publicLimits.blocks) {
    const wave: typeof queue = [];
    while (queue.length && wave.length < 4 && result.length + wave.length < publicLimits.pages) {
      const item = queue.shift()!;
      const key = item.id.replace(/-/g, "");
      if (done.has(key)) continue;
      done.add(key);
      wave.push(item);
    }
    await Promise.all(wave.map(readOne));
  }
  return notionToSource(result, rootId);
}
