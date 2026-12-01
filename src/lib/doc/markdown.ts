import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkFrontmatter from "remark-frontmatter";
import { parse as parseYaml } from "yaml";
import type { Root, RootContent, PhrasingContent, ListItem as MdListItem } from "mdast";
import { embedProvider, type BlockOf, type CalloutTone, type DocBlock, type DocLink, type ListItem } from "./types";

// Markdown (GFM, Obsidian and Notion-export flavors) → DocBlocks.
// Handles: frontmatter, GFM alerts and Obsidian callouts (`> [!note]`, foldable `> [!faq]-` = toggle),
// <details>/<summary> toggles, Notion's <aside> callouts, [[wiki links]] and ![[embeds]], lone links
// to video/map pages (embeds) and lone links to other .md files (child pages).

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkFrontmatter, ["yaml"]);

export function parseMdast(source: string): Root {
  return processor.parse(preprocess(source)) as Root;
}

// Obsidian wiki syntax becomes plain Markdown before parsing: ![[a.png]] → image, [[Page|label]] → link.
function preprocess(source: string): string {
  return source.replace(/\r\n?/g, "\n")
    .replace(/!\[\[([^\]|]+?)(?:\|[^\]]*)?\]\]/g, (_, target: string) => `![](${encodeURI(target.trim())})`)
    .replace(/\[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) => `[${(label ?? target).trim()}](${encodeURI(target.trim())}.md)`);
}

const TONES: Record<string, CalloutTone> = { note: "note", info: "info", abstract: "info", summary: "info", todo: "info", tip: "tip", hint: "tip", important: "tip", success: "tip", check: "tip", done: "tip",
  question: "info", help: "info", faq: "info", warning: "warning", caution: "warning", attention: "warning", failure: "danger", fail: "danger", missing: "danger", danger: "danger", error: "danger", bug: "danger", example: "note", quote: "note", cite: "note" };

export type ParsedMarkdown = { meta: Record<string, string>; blocks: DocBlock[] };

export function parseMarkdown(source: string): ParsedMarkdown {
  const root = parseMdast(source);
  let meta: Record<string, string> = {};
  const body: RootContent[] = [];
  for (const node of root.children) {
    if (node.type === "yaml") meta = readYaml(node.value);
    else body.push(node);
  }
  return { meta, blocks: convert(body) };
}

function readYaml(text: string): Record<string, string> {
  try {
    const data: unknown = parseYaml(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data as Record<string, unknown>).flatMap(([k, v]) =>
      v == null ? [] : [[k.toLowerCase(), Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v)]]));
  } catch { return {}; }
}

// ---- inline ----
export function inlineMd(nodes: PhrasingContent[]): string {
  return nodes.map(n => {
    switch (n.type) {
      case "text": return n.value.replace(/([*_`[\]])/g, "\\$1");
      case "strong": return `**${inlineMd(n.children)}**`;
      case "emphasis": return `*${inlineMd(n.children)}*`;
      case "delete": return `~~${inlineMd(n.children)}~~`;
      case "inlineCode": return `\`${n.value}\``;
      case "break": return "  \n";
      case "link": return `[${inlineMd(n.children)}](${n.url})`;
      case "image": return `![${n.alt ?? ""}](${n.url})`;
      case "html": return "";
      default: return "children" in n ? inlineMd(n.children as PhrasingContent[]) : "value" in n ? String(n.value) : "";
    }
  }).join("");
}
export function inlineText(nodes: PhrasingContent[]): string {
  return nodes.map(n => n.type === "text" || n.type === "inlineCode" ? n.value : n.type === "break" ? "\n" : n.type === "image" ? "" : "children" in n ? inlineText(n.children as PhrasingContent[]) : "").join("");
}
function linksOf(nodes: PhrasingContent[]): DocLink[] {
  return nodes.flatMap(n => n.type === "link" ? [{ text: inlineText(n.children).trim(), href: n.url }] : "children" in n ? linksOf(n.children as PhrasingContent[]) : []);
}

// ---- blocks ----
function convert(nodes: RootContent[]): DocBlock[] {
  const out: DocBlock[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    // HTML containers span several mdast nodes: <details><summary>…</summary> … </details> and <aside> … </aside>.
    if (node.type === "html") {
      const open = node.value.trim();
      const tag = /^<details/i.test(open) ? "details" : /^<aside/i.test(open) ? "aside" : "";
      if (tag) {
        const close = new RegExp(`</${tag}>\\s*$`, "i");
        const inner: RootContent[] = [];
        let summary = open.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? "";
        let text = open.replace(/<\/?(details|aside|summary)[^>]*>/gi, "").replace(/<summary>[\s\S]*?<\/summary>/i, "").trim();
        if (summary) text = text.replace(summary, "").trim();
        let j = i;
        if (!close.test(open)) {
          for (j = i + 1; j < nodes.length; j++) {
            const n = nodes[j];
            if (n.type === "html" && close.test(n.value.trim())) break;
            if (n.type === "html" && !summary) { const s = n.value.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1]; if (s) { summary = s.replace(/<[^>]+>/g, "").trim(); continue; } }
            inner.push(n);
          }
        }
        i = j;
        const children = convert(inner);
        if (text) children.unshift(paragraphOf(text));
        if (tag === "details") out.push({ type: "toggle", summary: summary || "더 보기", children });
        else out.push(calloutFrom(children));
        continue;
      }
      // READMEs often write their title and logo in HTML: <h1>–<h3> become headings and an <img>
      // keeps its image; other raw HTML is dropped (it would not render in a builder block).
      const img = node.value.match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i);
      if (img) out.push({ type: "image", src: img[1], alt: node.value.match(/alt=["']([^"']*)["']/i)?.[1] ?? "" });
      for (const h of node.value.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)) {
        const text = h[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").trim();
        if (text) out.push({ type: "heading", depth: Number(h[1]) as 1 | 2 | 3, text });
      }
      continue;
    }
    out.push(...block(node));
  }
  return out;
}

const paragraphOf = (text: string): BlockOf<"paragraph"> => ({ type: "paragraph", text, md: text, links: [] });

// Notion exports callouts as <aside> with the emoji first.
function calloutFrom(children: DocBlock[]): BlockOf<"callout"> {
  const first = children[0];
  let icon = "", text = "", md = "";
  if (first?.type === "paragraph") {
    const m = first.text.match(/^(\p{Extended_Pictographic}️?)\s*/u);
    icon = m?.[1] ?? "";
    text = first.text.slice(m?.[0].length ?? 0); md = first.md.replace(/^(\p{Extended_Pictographic}️?)\s*/u, "");
    children = children.slice(1);
  }
  return { type: "callout", tone: icon === "⚠️" || icon === "❗" ? "warning" : icon === "🚫" || icon === "❌" ? "danger" : icon === "✅" || icon === "💡" ? "tip" : "note", icon, title: "", text, md, children };
}

function block(node: RootContent): DocBlock[] {
  switch (node.type) {
    case "heading": return [{ type: "heading", depth: node.depth, text: inlineText(node.children).trim(), md: inlineMd(node.children).trim() }];
    case "thematicBreak": return [{ type: "divider" }];
    case "code": return [{ type: "code", lang: node.lang ?? "", code: node.value }];
    case "table": {
      const rows = node.children.map(r => r.children.map(c => inlineText(c.children).trim()));
      return [{ type: "table", head: rows[0] ?? [], rows: rows.slice(1) }];
    }
    case "list": return [{ type: "list", ordered: !!node.ordered, items: node.children.map(listItem) }];
    case "blockquote": return [quote(node.children)];
    case "paragraph": return paragraph(node.children);
    default: return [];
  }
}

function listItem(item: MdListItem): ListItem {
  const [first, ...rest] = item.children;
  const lead = first?.type === "paragraph" ? first : null;
  return { text: lead ? inlineText(lead.children).trim() : "", md: lead ? inlineMd(lead.children).trim() : "", checked: item.checked ?? null, children: convert(lead ? rest : item.children) };
}

function paragraph(children: PhrasingContent[]): DocBlock[] {
  const meaningful = children.filter(c => !(c.type === "text" && !c.value.trim()) && c.type !== "break");
  // Only images: each becomes an image block.
  if (meaningful.length && meaningful.every(c => c.type === "image")) return meaningful.map(c => c.type === "image" ? { type: "image", src: c.url, alt: c.alt ?? "" } : null).filter(Boolean) as DocBlock[];
  // A linked image alone keeps the image.
  if (meaningful.length === 1 && meaningful[0].type === "link" && meaningful[0].children.length === 1 && meaningful[0].children[0].type === "image") {
    const img = meaningful[0].children[0]; return [{ type: "image", src: img.url, alt: img.alt ?? "" }];
  }
  // A link alone on its line: an embed (video, map) or a link to another page of the source.
  if (meaningful.length === 1 && meaningful[0].type === "link") {
    const link = meaningful[0], title = inlineText(link.children).trim();
    const provider = embedProvider(link.url);
    if (provider) return [{ type: "embed", url: link.url, provider, title: title === link.url ? "" : title }];
    if (isPageHref(link.url)) return [{ type: "page", ref: decodeHref(link.url), title, icon: "" }];
  }
  const text = inlineText(children).trim();
  if (!text) return [];
  // A bare URL line that is a video or map page.
  if (/^https?:\/\/\S+$/.test(text)) { const provider = embedProvider(text); if (provider) return [{ type: "embed", url: text, provider, title: "" }]; }
  return [{ type: "paragraph", text, md: inlineMd(children).trim(), links: linksOf(children) }];
}

export const isPageHref = (href: string) => !/^[a-z]+:/i.test(href) && !href.startsWith("#") && /\.(md|markdown|mdx)(#.*)?$/i.test(href);
export const decodeHref = (href: string) => { try { return decodeURI(href.replace(/#.*$/, "")); } catch { return href.replace(/#.*$/, ""); } };

function quote(children: RootContent[]): DocBlock {
  const first = children[0];
  // GFM alerts and Obsidian callouts: the first line is [!TYPE] with an optional fold mark and title.
  if (first?.type === "paragraph" && first.children[0]?.type === "text") {
    const head = first.children[0].value.match(/^\[!([\w-]+)\]([+-]?)[ \t]*([^\n]*)\n?/);
    if (head) {
      const [whole, kind, fold, title] = head;
      const firstRest: PhrasingContent[] = [{ ...first.children[0], value: first.children[0].value.slice(whole.length) }, ...first.children.slice(1)];
      const body = convert([...(inlineText(firstRest).trim() ? [{ ...first, children: firstRest }] : []), ...children.slice(1)]);
      const toneKey = kind.toLowerCase();
      if (fold || toneKey === "toggle" || toneKey === "faq") return { type: "toggle", summary: title.trim() || "더 보기", children: body };
      const lead = body[0]?.type === "paragraph" ? body[0] : null;
      return { type: "callout", tone: TONES[toneKey] ?? "note", icon: "", title: title.trim(), text: lead?.text ?? "", md: lead?.md ?? "", children: lead ? body.slice(1) : body };
    }
  }
  const blocks = convert(children);
  const paras = blocks.filter((b): b is BlockOf<"paragraph"> => b.type === "paragraph");
  let cite = "";
  const last = paras.at(-1);
  if (last && paras.length > 1 && /^(—|―|–|--|-)\s*\S/.test(last.text)) { cite = last.text.replace(/^(—|―|–|--|-)\s*/, ""); paras.pop(); }
  else if (last) { const m = last.text.match(/\n\s*(—|―|–|--)\s*([^\n]+)$/); if (m) { cite = m[2].trim(); last.text = last.text.slice(0, m.index).trim(); last.md = last.md.replace(/\s*(—|―|–|--)\s*[^\n]+$/, "").trim(); } }
  return { type: "quote", text: paras.map(p => p.text).join("\n"), md: paras.map(p => p.md).join("\n\n"), cite };
}
