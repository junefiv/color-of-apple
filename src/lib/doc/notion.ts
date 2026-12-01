import { embedProvider, type BlockOf, type CalloutTone, type DbRow, type DbView, type DocBlock, type DocPage, type DocSource, type ListItem } from "./types";

// Notion's public API → DocSource. `fetchNotionSource` walks a page tree with an integration token
// (server side only: the token never reaches another host), `notionToSource` is the pure conversion.

/* eslint-disable @typescript-eslint/no-explicit-any -- Notion API JSON is read defensively field by field. */
type Raw = any;
export type RawNotionBlock = Raw & { children?: RawNotionBlock[] };
export type RawNotionPage = { id: string; page: Raw; blocks: RawNotionBlock[]; databases: Record<string, { meta: Raw; rows: Raw[] }> };

export function notionPageId(input: string): string | null {
  const clean = input.trim().replace(/-/g, "");
  const match = clean.match(/([0-9a-f]{32})(?:[?#].*)?$/i) ?? clean.match(/([0-9a-f]{32})/i);
  if (!match) return null;
  const id = match[1].toLowerCase();
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
}
const bare = (id: string) => id.replace(/-/g, "");

// ---- rich text ----
function richMd(rich: Raw[] = []): string {
  return rich.map(r => {
    let text: string = r.plain_text ?? "";
    if (!text) return "";
    if (r.type === "equation") return `\`${text}\``;
    const a = r.annotations ?? {};
    const lead = text.match(/^\s*/)?.[0] ?? "", tail = text.match(/\s*$/)?.[0] ?? "";
    let core = text.trim().replace(/([*_`[\]])/g, "\\$1");
    if (!core) return text;
    if (a.code) core = `\`${text.trim()}\``;
    // Bold and background highlights are the writer's emphasis.
    if (a.bold || /_background$/.test(a.color ?? "")) core = `**${core}**`;
    if (a.italic) core = `*${core}*`;
    if (a.strikethrough) core = `~~${core}~~`;
    const href = r.href ?? r.text?.link?.url;
    if (href) core = `[${core}](${href.startsWith("/") ? `page:${bare(href.slice(1).split(/[?#]/)[0]).slice(-32)}` : href})`;
    text = lead + core + tail;
    return text;
  }).join("");
}
const richText = (rich: Raw[] = []) => rich.map(r => r.plain_text ?? "").join("");
const linksOf = (rich: Raw[] = []) => rich.flatMap(r => (r.href ?? r.text?.link?.url) ? [{ text: (r.plain_text ?? "").trim(), href: r.href ?? r.text.link.url }] : []);
function fileUrl(f: Raw): string { return f?.type === "external" ? f.external?.url ?? "" : f?.type === "file" ? f.file?.url ?? "" : f?.type === "file_upload" ? "" : ""; }
const emojiOf = (icon: Raw) => icon?.type === "emoji" ? icon.emoji ?? "" : "";

function titleOf(page: Raw): string {
  for (const prop of Object.values(page?.properties ?? {}) as Raw[]) if (prop?.type === "title") return richText(prop.title).trim();
  return richText(page?.title ?? []).trim() || "제목 없음";
}
export function propText(prop: Raw): string {
  switch (prop?.type) {
    case "title": return richText(prop.title);
    case "rich_text": return richText(prop.rich_text);
    case "number": return prop.number == null ? "" : String(prop.number);
    case "select": return prop.select?.name ?? "";
    case "status": return prop.status?.name ?? "";
    case "multi_select": return (prop.multi_select ?? []).map((s: Raw) => s.name).join(", ");
    case "date": return prop.date ? [prop.date.start, prop.date.end].filter(Boolean).join(" → ") : "";
    case "checkbox": return prop.checkbox ? "✓" : "";
    case "url": return prop.url ?? "";
    case "email": return prop.email ?? "";
    case "phone_number": return prop.phone_number ?? "";
    case "people": return (prop.people ?? []).map((p: Raw) => p.name).filter(Boolean).join(", ");
    case "files": return (prop.files ?? []).map((f: Raw) => f.name).join(", ");
    case "created_time": return prop.created_time?.slice(0, 10) ?? "";
    case "last_edited_time": return prop.last_edited_time?.slice(0, 10) ?? "";
    case "formula": return String(prop.formula?.[prop.formula?.type] ?? "");
    case "unique_id": return prop.unique_id ? `${prop.unique_id.prefix ?? ""}${prop.unique_id.number}` : "";
    default: return "";
  }
}
const calloutTone = (color: string, icon: string): CalloutTone => /red/.test(color) || icon === "🚫" || icon === "❌" ? "danger" : /yellow|orange/.test(color) || icon === "⚠️" ? "warning" : /green/.test(color) || icon === "✅" || icon === "💡" ? "tip" : /blue|purple/.test(color) ? "info" : "note";

// ---- blocks ----
function blocks(raw: RawNotionBlock[]): DocBlock[] {
  const out: DocBlock[] = [];
  for (const b of raw) {
    const data = b[b.type] ?? {};
    const kids = () => blocks(b.children ?? []);
    const item = (checked: boolean | null): ListItem => ({ text: richText(data.rich_text).trim(), md: richMd(data.rich_text).trim(), checked, children: kids() });
    const pushItem = (ordered: boolean, li: ListItem) => {
      const last = out.at(-1);
      if (last?.type === "list" && last.ordered === ordered && (li.checked === null) === (last.items[0]?.checked === null)) last.items.push(li);
      else out.push({ type: "list", ordered, items: [li], sid: bare(b.id) });
    };
    switch (b.type) {
      case "paragraph": { const text = richText(data.rich_text).trim(); if (text) out.push({ type: "paragraph", text, md: richMd(data.rich_text).trim(), links: linksOf(data.rich_text), sid: bare(b.id) }); out.push(...kids()); break; }
      case "heading_1": case "heading_2": case "heading_3": {
        const depth = Number(b.type.slice(-1)) as 1 | 2 | 3;
        if (data.is_toggleable) out.push({ type: "toggle", summary: richText(data.rich_text).trim(), children: kids(), sid: bare(b.id) });
        else out.push({ type: "heading", depth, text: richText(data.rich_text).trim(), md: richMd(data.rich_text).trim(), sid: bare(b.id) });
        break;
      }
      case "bulleted_list_item": pushItem(false, item(null)); break;
      case "numbered_list_item": pushItem(true, item(null)); break;
      case "to_do": pushItem(false, item(!!data.checked)); break;
      case "toggle": out.push({ type: "toggle", summary: richText(data.rich_text).trim(), children: kids(), sid: bare(b.id) }); break;
      case "quote": { const text = richText(data.rich_text).trim(); const children = kids(); const cite = children.length === 1 && children[0].type === "paragraph" && /^(—|―|–|-)/.test(children[0].text) ? children[0].text.replace(/^(—|―|–|-)\s*/, "") : ""; out.push({ type: "quote", text, md: richMd(data.rich_text).trim(), cite, sid: bare(b.id) }); if (!cite) out.push(...children); break; }
      case "callout": { const icon = emojiOf(data.icon); out.push({ type: "callout", tone: calloutTone(data.color ?? "", icon), icon, title: "", text: richText(data.rich_text).trim(), md: richMd(data.rich_text).trim(), children: kids(), sid: bare(b.id) }); break; }
      case "code": out.push({ type: "code", lang: data.language === "plain text" ? "" : data.language ?? "", code: richText(data.rich_text), sid: bare(b.id) }); break;
      case "equation": out.push({ type: "code", lang: "math", code: data.expression ?? "", sid: bare(b.id) }); break;
      case "divider": out.push({ type: "divider", sid: bare(b.id) }); break;
      case "image": { const src = fileUrl(data); if (src) out.push({ type: "image", src, alt: richText(data.caption).trim(), sid: bare(b.id) }); break; }
      case "video": case "embed": case "bookmark": case "link_preview": case "pdf": case "file": {
        const url = data.url ?? fileUrl(data); if (!url) break;
        const provider = embedProvider(url);
        out.push({ type: "embed", url, provider: provider ?? "link", title: richText(data.caption).trim() || data.name || "", sid: bare(b.id) });
        break;
      }
      case "table": {
        const rows: string[][] = (b.children ?? []).filter((r: Raw) => r.type === "table_row").map((r: Raw) => (r.table_row?.cells ?? []).map((c: Raw[]) => richText(c).trim()));
        out.push({ type: "table", head: data.has_column_header === false ? rows[0]?.map((_, i) => `열 ${i + 1}`) ?? [] : rows[0] ?? [], rows: data.has_column_header === false ? rows : rows.slice(1), sid: bare(b.id) });
        break;
      }
      case "column_list": out.push({ type: "columns", columns: (b.children ?? []).map((c: RawNotionBlock) => blocks(c.children ?? [])), sid: bare(b.id) }); break;
      case "synced_block": case "column": case "template": out.push(...kids()); break;
      case "child_page": out.push({ type: "page", ref: bare(b.id), title: data.title ?? "", icon: "", sid: bare(b.id) }); break;
      case "link_to_page": { const id = data.page_id ?? data.database_id; if (id) out.push({ type: "page", ref: bare(id), title: "", icon: "", sid: bare(b.id) }); break; }
      case "child_database": out.push({ type: "database", ref: bare(b.id), title: data.title ?? "", view: "table", columns: [], rows: [], sid: bare(b.id) }); break;
      default: break; // table_of_contents, breadcrumb, unsupported: the site draws its own.
    }
  }
  return out;
}

export function notionToSource(pagesRaw: RawNotionPage[], rootId: string): DocSource {
  const pages: Record<string, DocPage> = {};
  for (const raw of pagesRaw) {
    const ref = bare(raw.id);
    const props: Record<string, string> = {};
    for (const [name, prop] of Object.entries(raw.page?.properties ?? {}) as [string, Raw][]) if (prop?.type !== "title") { const v = propText(prop); if (v) props[name.toLowerCase()] = v; }
    let doc = blocks(raw.blocks);
    // Databases carry their rows; each row is also a page of its own.
    doc = doc.map(function fill(b): DocBlock {
      if (b.type === "database") {
        const db = raw.databases[b.ref];
        if (!db) return b;
        const columns = Object.entries(db.meta?.properties ?? {}).sort(([, a]: [string, Raw], [, c]: [string, Raw]) => (a.type === "title" ? -1 : 0) - (c.type === "title" ? -1 : 0)).map(([name]) => name);
        const rows: DbRow[] = db.rows.map((row: Raw) => ({ ref: bare(row.id), title: titleOf(row), cover: fileUrl(row.cover), props: Object.fromEntries(Object.entries(row.properties ?? {}).filter(([, p]: [string, Raw]) => p.type !== "title").map(([k, p]) => [k, propText(p)])) }));
        const view: DbView = rows.some(r => r.cover) ? "gallery" : columns.some(c => db.meta?.properties?.[c]?.type === "date") ? "list" : "table";
        return { ...b, title: b.title || richText(db.meta?.title ?? []), columns, rows, view };
      }
      if (b.type === "callout" || b.type === "toggle") return { ...b, children: b.children.map(fill) };
      if (b.type === "columns") return { ...b, columns: b.columns.map(c => c.map(fill)) };
      return b;
    });
    pages[ref] = { ref, title: titleOf(raw.page), icon: emojiOf(raw.page?.icon), cover: fileUrl(raw.page?.cover), meta: props, blocks: doc, children: [] };
  }
  // The tree follows where pages are linked: child pages, then database rows, in reading order.
  const seen = new Set([bare(rootId)]);
  const walk = (ref: string) => {
    const page = pages[ref]; if (!page) return;
    const refs = page.blocks.flatMap(function collect(b): string[] { return b.type === "page" ? [b.ref] : b.type === "database" ? b.rows.map(r => r.ref) : b.type === "callout" || b.type === "toggle" ? b.children.flatMap(collect) : b.type === "columns" ? b.columns.flat().flatMap(collect) : []; });
    for (const child of refs) if (pages[child] && !seen.has(child)) { seen.add(child); page.children.push(child); walk(child); }
  };
  walk(bare(rootId));
  for (const page of Object.values(pages)) page.blocks = page.blocks.map(b => b.type === "page" && pages[b.ref] ? { ...b, title: b.title || pages[b.ref].title, icon: pages[b.ref].icon } : b);
  return { kind: "notion", label: pages[bare(rootId)]?.title ?? "Notion", root: bare(rootId), pages };
}

// ---- fetching (server) ----
const API = "https://api.notion.com/v1";
export type NotionFetchLimits = { pages: number; depth: number; rows: number; blocks: number };
export const notionLimits: NotionFetchLimits = { pages: 80, depth: 5, rows: 60, blocks: 2500 };

export class NotionError extends Error { constructor(public code: string, public status = 400) { super(code); } }

export async function fetchNotionSource(rootInput: string, token: string, opts: { limits?: NotionFetchLimits; inline?: (url: string) => Promise<string> } = {}): Promise<DocSource> {
  const limits = opts.limits ?? notionLimits;
  const rootId = notionPageId(rootInput);
  if (!rootId) throw new NotionError("invalid_page");
  let blockCount = 0;
  const call = async (path: string, init?: RequestInit): Promise<Raw> => {
    const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Notion-Version": "2022-06-28", "Content-Type": "application/json" }, cache: "no-store" });
    if (res.status === 401) throw new NotionError("notion_unauthorized", 401);
    if (res.status === 404) throw new NotionError("notion_not_shared", 404);
    if (res.status === 429) throw new NotionError("notion_rate_limited", 429);
    if (!res.ok) throw new NotionError("notion_failed", 502);
    return res.json();
  };
  const children = async (id: string, depth: number): Promise<RawNotionBlock[]> => {
    const out: RawNotionBlock[] = [];
    let cursor: string | undefined;
    do {
      const data = await call(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`);
      out.push(...(data.results ?? []));
      cursor = data.has_more ? data.next_cursor : undefined;
      blockCount += data.results?.length ?? 0;
      if (blockCount > limits.blocks) break;
    } while (cursor);
    for (const b of out) if (b.has_children && b.type !== "child_page" && b.type !== "child_database" && depth < 6 && blockCount <= limits.blocks) b.children = await children(b.id, depth + 1);
    return out;
  };
  const result: RawNotionPage[] = [];
  const queue: { id: string; depth: number; page?: Raw }[] = [{ id: rootId, depth: 0 }];
  const done = new Set<string>();
  while (queue.length && result.length < limits.pages) {
    const { id, depth, page: known } = queue.shift()!;
    if (done.has(bare(id))) continue;
    done.add(bare(id));
    const page = known ?? await call(`/pages/${id}`);
    const tree = await children(id, 0);
    const databases: RawNotionPage["databases"] = {};
    const visit = async (list: RawNotionBlock[]) => {
      for (const b of list) {
        if (b.type === "child_page" && depth < limits.depth) queue.push({ id: b.id, depth: depth + 1 });
        if (b.type === "link_to_page" && b.link_to_page?.page_id && depth < limits.depth) queue.push({ id: b.link_to_page.page_id, depth: depth + 1 });
        if (b.type === "child_database") {
          try {
            const meta = await call(`/databases/${b.id}`);
            const data = await call(`/databases/${b.id}/query`, { method: "POST", body: JSON.stringify({ page_size: Math.min(100, limits.rows) }) });
            databases[bare(b.id)] = { meta, rows: data.results ?? [] };
            if (depth < limits.depth) for (const row of data.results ?? []) queue.push({ id: row.id, depth: depth + 1, page: row });
          } catch (error) { if (error instanceof NotionError && error.code === "notion_unauthorized") throw error; }
        }
        if (b.children) await visit(b.children);
      }
    };
    await visit(tree);
    result.push({ id, page, blocks: tree, databases });
  }
  const source = notionToSource(result, rootId);
  // Notion-hosted file URLs expire within the hour, so they are copied in while still valid.
  if (opts.inline) {
    const swap = async (url: string) => /amazonaws\.com|notion-static|secure\.notion|file\.notion\.so/.test(url) ? await opts.inline!(url).catch(() => "") : url;
    for (const page of Object.values(source.pages)) {
      page.cover = page.cover ? await swap(page.cover) : "";
      const fix = async (list: DocBlock[]): Promise<DocBlock[]> => Promise.all(list.map(async b => {
        if (b.type === "image") return { ...b, src: await swap(b.src) } as BlockOf<"image">;
        if (b.type === "database") return { ...b, rows: await Promise.all(b.rows.map(async r => ({ ...r, cover: r.cover ? await swap(r.cover) : "" }))) };
        if (b.type === "callout" || b.type === "toggle") return { ...b, children: await fix(b.children) };
        if (b.type === "columns") return { ...b, columns: await Promise.all(b.columns.map(fix)) };
        if (b.type === "list") return { ...b, items: await Promise.all(b.items.map(async i => ({ ...i, children: await fix(i.children) }))) };
        return b;
      }));
      page.blocks = (await fix(page.blocks)).filter(b => b.type !== "image" || b.src);
    }
  }
  return source;
}
