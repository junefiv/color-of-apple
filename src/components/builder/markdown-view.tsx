"use client";

import { useMemo, type ReactNode } from "react";
import type { RootContent, PhrasingContent, Blockquote } from "mdast";
import { parseMdast, inlineText } from "@/lib/doc/markdown";
import { slugify } from "@/lib/doc/slug";

// Draws Markdown inside builder frames (prose, document pages). Links are spans carrying data-href:
// a click in the editor must select the block, not leave the page, and the export turns them into
// real anchors. GFM alerts become callout boxes and foldable callouts become <details> toggles.
const TONE_ICON: Record<string, string> = { note: "📝", tip: "💡", important: "✨", info: "ℹ️", warning: "⚠️", caution: "⚠️", danger: "⛔", success: "✅", question: "❓", example: "🔎", quote: "❝" };

export function headingsOf(md: string): { depth: number; text: string; id: string }[] {
  const seen = new Map<string, number>();
  return parseMdast(md).children.flatMap(n => {
    if (n.type !== "heading" || n.depth > 3) return [];
    const text = inlineText(n.children).trim();
    return [{ depth: n.depth, text, id: uniqueSlug(text, seen) }];
  });
}
function uniqueSlug(text: string, seen: Map<string, number>) {
  const base = slugify(text) || "section";
  const count = seen.get(base) ?? 0; seen.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}

export function MarkdownView({ md, lead = false, className = "" }: { md: string; lead?: boolean; className?: string }) {
  const tree = useMemo(() => parseMdast(md), [md]);
  const seen = new Map<string, number>();
  const leadNode = lead ? tree.children.find(n => n.type === "paragraph") : undefined;
  const inline = (nodes: PhrasingContent[], key = ""): ReactNode[] => nodes.map((n, i) => {
    const k = `${key}${i}`;
    switch (n.type) {
      case "text": return n.value;
      // Bold in the document is what its writer emphasized: drawn in 포인트.
      case "strong": return <strong key={k} className="pt-em">{inline(n.children, k)}</strong>;
      case "emphasis": return <em key={k}>{inline(n.children, k)}</em>;
      case "delete": return <del key={k}>{inline(n.children, k)}</del>;
      case "inlineCode": return <code key={k}>{n.value}</code>;
      case "break": return <br key={k} />;
      case "link": return <span key={k} className="mdv-a" data-href={n.url}>{inline(n.children, k)}</span>;
      // eslint-disable-next-line @next/next/no-img-element -- document images: data URLs or the source's own hosts
      case "image": return <img key={k} src={n.url} alt={n.alt ?? ""} draggable={false} />;
      default: return "children" in n ? <span key={k}>{inline(n.children as PhrasingContent[], k)}</span> : null;
    }
  });
  const quote = (n: Blockquote, k: string): ReactNode => {
    const first = n.children[0];
    if (first?.type === "paragraph" && first.children[0]?.type === "text") {
      const head = first.children[0].value.match(/^\[!([\w-]+)\]([+-]?)[ \t]*([^\n]*)\n?/);
      if (head) {
        const [whole, kind, fold, title] = head;
        const rest = { ...first, children: [{ ...first.children[0], value: first.children[0].value.slice(whole.length) }, ...first.children.slice(1)] as PhrasingContent[] };
        const body = [...(inlineText(rest.children).trim() ? [rest] : []), ...n.children.slice(1)] as RootContent[];
        const tone = kind.toLowerCase();
        if (fold || tone === "toggle" || tone === "faq") return <details key={k} className="mdv-toggle" open={fold === "+"}><summary>{title || "더 보기"}</summary><div>{blocks(body, k)}</div></details>;
        return <div key={k} className="mdv-callout" data-tone={tone}><span className="mdv-callout-icon" aria-hidden>{TONE_ICON[tone] ?? "📌"}</span><div>{title && <b>{title}</b>}{blocks(body, k)}</div></div>;
      }
    }
    return <blockquote key={k}>{blocks(n.children as RootContent[], k)}</blockquote>;
  };
  function blocks(nodes: RootContent[], key = ""): ReactNode[] {
    return nodes.map((n, i) => {
      const k = `${key}-${i}`;
      switch (n.type) {
        case "heading": { const text = inlineText(n.children).trim(); const H = (`h${Math.min(6, n.depth + 1)}`) as "h2"; return <H key={k} id={uniqueSlug(text, seen)} data-depth={n.depth}>{inline(n.children, k)}</H>; }
        case "paragraph": {
          return <p key={k} className={n === leadNode ? "mdv-lead" : undefined}>{inline(n.children, k)}</p>;
        }
        case "list": { const L = n.ordered ? "ol" : "ul"; return <L key={k} className={n.children.some(c => c.checked != null) ? "mdv-tasks" : undefined}>{n.children.map((li, j) => <li key={j} data-checked={li.checked == null ? undefined : li.checked}>{li.checked != null && <i className="mdv-check" aria-hidden />}{blocks(li.children as RootContent[], `${k}-${j}`)}</li>)}</L>; }
        case "blockquote": return quote(n, k);
        case "code": return <pre key={k} className="mdv-code" data-lang={n.lang || undefined}><code>{n.value}</code></pre>;
        case "thematicBreak": return <hr key={k} />;
        case "table": return <div key={k} className="mdv-table"><table><thead><tr>{n.children[0]?.children.map((c, j) => <th key={j}>{inline(c.children, `${k}h${j}`)}</th>)}</tr></thead>
          <tbody>{n.children.slice(1).map((r, j) => <tr key={j}>{r.children.map((c, m) => <td key={m}>{inline(c.children, `${k}${j}-${m}`)}</td>)}</tr>)}</tbody></table></div>;
        default: return null;
      }
    });
  }
  return <div className={`mdv ${className}`}>{blocks(tree.children.filter(n => n.type !== "yaml") as RootContent[])}</div>;
}
