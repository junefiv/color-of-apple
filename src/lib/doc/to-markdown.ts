import type { DocBlock } from "./types";

// DocBlocks → Markdown for the prose and document-page blocks. Callouts use the GFM alert form and
// toggles the Obsidian foldable callout, so the builder's Markdown view can draw both again.
// `pageHref` turns a page ref into the site path its link should point at.
export function toMarkdown(blocks: DocBlock[], pageHref: (ref: string) => string = ref => ref, depth = 0): string {
  const pad = "  ".repeat(depth);
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading": out.push(`${"#".repeat(Math.min(6, b.depth))} ${b.text}`); break;
      case "paragraph": out.push(b.md || b.text); break;
      case "image": out.push(`![${b.alt}](${b.src})`); break;
      case "divider": out.push("---"); break;
      case "code": out.push(`\`\`\`${b.lang}\n${b.code}\n\`\`\``); break;
      case "quote": out.push([...(b.md || b.text).split("\n"), ...(b.cite ? ["", `— ${b.cite}`] : [])].map(l => `> ${l}`.trimEnd()).join("\n")); break;
      case "callout": {
        const head = `> [!${b.tone.toUpperCase()}]${b.title ? ` ${b.title}` : ""}`;
        const body = [b.icon ? `${b.icon} ${b.md || b.text}` : b.md || b.text, toMarkdown(b.children, pageHref)].filter(Boolean).join("\n\n");
        out.push([head, ...body.split("\n").map(l => `> ${l}`.trimEnd())].join("\n"));
        break;
      }
      case "toggle": {
        const body = toMarkdown(b.children, pageHref);
        out.push([`> [!TOGGLE]- ${b.summary}`, ...body.split("\n").map(l => `> ${l}`.trimEnd())].join("\n"));
        break;
      }
      case "list": out.push(b.items.map((item, i) => {
        const mark = b.ordered ? `${i + 1}.` : "-";
        const check = item.checked === null ? "" : item.checked ? "[x] " : "[ ] ";
        const nested = item.children.length ? `\n${toMarkdown(item.children, pageHref, depth + 1)}` : "";
        return `${pad}${mark} ${check}${item.md || item.text}${nested}`;
      }).join("\n")); continue;
      case "table": {
        if (!b.head.length) break;
        const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
        out.push([`| ${b.head.map(cell).join(" | ")} |`, `| ${b.head.map(() => "---").join(" | ")} |`, ...b.rows.map(r => `| ${b.head.map((_, i) => cell(r[i] ?? "")).join(" | ")} |`)].join("\n"));
        break;
      }
      case "embed": out.push(`[${b.title || b.url}](${b.url})`); break;
      case "columns": out.push(b.columns.map(c => toMarkdown(c, pageHref)).filter(Boolean).join("\n\n")); break;
      case "page": out.push(`[${b.icon ? `${b.icon} ` : ""}${b.title}](${pageHref(b.ref)})`); break;
      case "database": {
        const cols = b.columns.length ? b.columns : ["이름"];
        out.push([`**${b.title}**`, "", `| ${cols.join(" | ")} |`, `| ${cols.map(() => "---").join(" | ")} |`,
          ...b.rows.map(r => `| ${cols.map((c, i) => i === 0 ? `[${r.title}](${pageHref(r.ref)})` : (r.props[c] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`)].join("\n"));
        break;
      }
    }
    if (depth) out[out.length - 1] = out[out.length - 1].split("\n").map(l => pad + l).join("\n");
  }
  return out.filter(Boolean).join(depth ? "\n" : "\n\n");
}
