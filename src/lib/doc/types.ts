// The common document tree every source (Markdown, Obsidian vault, Notion export or API, a raw URL)
// is read into before it becomes a site. Text is kept twice where it matters: `text` is plain (for
// fields of builder blocks) and `md` is inline Markdown (for prose, where emphasis and links survive).
export type CalloutTone = "note" | "tip" | "info" | "warning" | "danger";
export type EmbedProvider = "youtube" | "vimeo" | "map" | "figma" | "link";
export type DbView = "table" | "gallery" | "board" | "list" | "calendar";

export type DocLink = { text: string; href: string };
export type ListItem = { text: string; md: string; checked: boolean | null; children: DocBlock[] };
export type DbRow = { ref: string; title: string; props: Record<string, string>; cover: string };

export type DocBlock = { sid?: string } & (
  | { type: "heading"; depth: 1 | 2 | 3 | 4 | 5 | 6; text: string; md?: string }
  | { type: "paragraph"; text: string; md: string; links: DocLink[] }
  | { type: "image"; src: string; alt: string }
  | { type: "list"; ordered: boolean; items: ListItem[] }
  | { type: "quote"; text: string; md: string; cite: string }
  | { type: "callout"; tone: CalloutTone; icon: string; title: string; text: string; md: string; children: DocBlock[] }
  | { type: "toggle"; summary: string; children: DocBlock[] }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "code"; lang: string; code: string }
  | { type: "divider" }
  | { type: "embed"; url: string; provider: EmbedProvider; title: string }
  | { type: "columns"; columns: DocBlock[][] }
  // A link to another page of the same source (a Notion child page, a relative .md link, a [[wiki link]]).
  | { type: "page"; ref: string; title: string; icon: string }
  | { type: "database"; ref: string; title: string; view: DbView; columns: string[]; rows: DbRow[] }
);
export type BlockOf<T extends DocBlock["type"]> = Extract<DocBlock, { type: T }>;

export type DocPage = {
  ref: string;
  title: string;
  // The title with the writer's emphasis kept as **…** (see emphOf), when it had any.
  titleEm?: string;
  icon: string;
  cover: string;
  // Frontmatter or Notion page properties; `layout`, `slug`, `nav`, `hidden`, `order` steer the build.
  meta: Record<string, string>;
  blocks: DocBlock[];
  // Child pages in reading order (refs into DocSource.pages).
  children: string[];
};

export type SourceKind = "markdown" | "zip" | "notion" | "url" | "github";
// `homepage` is where the source lives (a GitHub repository), for a closing "see it there" button.
export type DocSource = { kind: SourceKind; label: string; root: string; pages: Record<string, DocPage>; homepage?: string };

export const plainOf = (blocks: DocBlock[]): string => blocks.map(b => {
  switch (b.type) {
    case "heading": case "paragraph": case "quote": return b.text;
    case "callout": return [b.title, b.text, plainOf(b.children)].filter(Boolean).join(" ");
    case "toggle": return `${b.summary} ${plainOf(b.children)}`;
    case "list": return b.items.map(i => [i.text, plainOf(i.children)].filter(Boolean).join(" ")).join("\n");
    case "table": return [b.head, ...b.rows].map(r => r.join(" · ")).join("\n");
    case "code": return b.code;
    case "columns": return b.columns.map(plainOf).join("\n");
    case "page": case "database": return b.title;
    default: return "";
  }
}).filter(Boolean).join("\n");

// Short, stable ids: a section keeps its id across syncs as long as its heading and position stay.
// Inline Markdown → plain text that keeps only emphasis, as **…** (bold and ==highlight==): the
// words a document's writer stressed, which the site draws in 포인트. Links keep their text.
export function emphOf(md: string): string {
  // Escaped characters (\*, \_, …) are literal text: set aside first so no rule below reads them as marks.
  const kept: string[] = [];
  const hold = (ch: string) => `\u0000${kept.push(ch) - 1}\u0000`;
  return md
    .replace(/\\([*_`[\]\\=~])/g, (_, ch: string) => hold(ch))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/==([^=]+)==/g, "**$1**")
    .replace(/__([^_]+)__/g, "**$1**")
    .replace(/(^|[^*])\*(?!\*)([^*]+)\*(?!\*)/g, "$1$2")
    .replace(/~~|`/g, "")
    .replace(/\*\*\s*\*\*/g, "")
    .replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)])
    .replace(/\s+/g, " ").trim();
}

export function hashId(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export function embedProvider(url: string): EmbedProvider | null {
  if (/^https?:\/\/(www\.)?(youtube\.com\/(watch|embed|shorts)|youtu\.be\/)/i.test(url)) return "youtube";
  if (/^https?:\/\/(www\.|player\.)?vimeo\.com\//i.test(url)) return "vimeo";
  if (/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|naver\.me|map\.naver\.com|map\.kakao\.com|kko\.to)/i.test(url)) return "map";
  if (/^https?:\/\/(www\.)?figma\.com\//i.test(url)) return "figma";
  return null;
}
export function youtubeId(url: string): string {
  return url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1] ?? "";
}
