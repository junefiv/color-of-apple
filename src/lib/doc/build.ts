import { allFields, type BlockSpec, type Config, type Field } from "../block-schema";
import { specOf } from "../blocks";
import { validImageData } from "../image-data";
import { defaultHeader, withHeaderDefaults, type HeaderMenuItem } from "../header-config";
import { applyLayoutPreset, newLayoutNode, type LayoutKind, type LayoutNode } from "../page-layout";
import { withHeroDefaults } from "../hero-config";
import { cardsPresets, withCardsDefaults, type CardItem } from "../cards-config";
import { ctaPresets, withCtaDefaults } from "../cta-config";
import { withFooterDefaults } from "../footer-config";
import type { SectionSurface } from "../section-surface";
import { newPageId, pagePath, type PageKind, type SiteDocument, type SitePage } from "../site";
import { BUNDLE_IMAGE, sectionSid } from "./bundle";
import { uniqueSlug } from "./slug";
import { toMarkdown } from "./to-markdown";
import { emphOf, hashId, plainOf, youtubeId, type BlockOf, type DocBlock, type DocLink, type DocPage, type DocSource } from "./types";

// Document → site, by rules alone (no AI): every page is cut into sections at its H2 headings, each
// section's shape (repeated H3s, images, numbers, toggles, tables, quotes…) is scored against the
// builder's blocks, and the best one is filled from the section's own words. Same document in,
// same site out — a sync redraws only what changed in the document.

// ---------- sections ----------
// `titleEm` / `textEm` keep the writer's emphasis as **…** (drawn in 포인트); `title` / `text` are plain.
export type Item = { title: string; titleEm: string; blocks: DocBlock[]; text: string; textEm: string; image: string; links: DocLink[]; emoji: string };
export type Section = { sid: string; index: number; title: string; titleEm: string; eyebrow: string; desc: string; blocks: DocBlock[]; items: Item[]; anchor: string };
export type PageCut = { intro: DocBlock[]; sections: Section[] };

const firstImage = (blocks: DocBlock[]): string => { for (const b of blocks) { if (b.type === "image") return b.src; if (b.type === "columns") { const s = firstImage(b.columns.flat()); if (s) return s; } } return ""; };
const linksIn = (blocks: DocBlock[]): DocLink[] => blocks.flatMap(b => b.type === "paragraph" ? b.links : b.type === "list" ? b.items.flatMap(i => [...linksFromMd(i.md), ...linksIn(i.children)]) : []);
const linksFromMd = (md: string): DocLink[] => [...md.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map(m => ({ text: m[1].replace(/\\(.)/g, "$1"), href: m[2] }));
const EMOJI = /^(\p{Extended_Pictographic}️?)\s*/u;

function itemsOf(blocks: DocBlock[]): Item[] {
  const out: Item[] = [];
  let cur: Item | null = null;
  for (const b of blocks) {
    if (b.type === "heading" && b.depth >= 3) {
      const emoji = b.text.match(EMOJI)?.[1] ?? "";
      cur = { title: b.text.replace(EMOJI, ""), titleEm: emphOf(b.md ?? b.text).replace(EMOJI, ""), blocks: [], text: "", textEm: "", image: "", links: [], emoji };
      out.push(cur);
    } else if (cur) cur.blocks.push(b);
  }
  for (const it of out) { it.text = plainOf(it.blocks.filter(b => b.type !== "image")).trim(); it.textEm = emphOf(it.blocks.flatMap(b => b.type === "paragraph" ? [b.md] : []).join(" ")) || it.text; it.image = firstImage(it.blocks); it.links = linksIn(it.blocks); }
  return out;
}

export function cutPage(page: DocPage): PageCut {
  const blocks = page.blocks;
  const hasH2 = blocks.some(b => b.type === "heading" && b.depth <= 2);
  const groups: { title: string; md: string; blocks: DocBlock[] }[] = [{ title: "", md: "", blocks: [] }];
  for (const b of blocks) {
    const split = hasH2 ? b.type === "heading" && b.depth <= 2 : b.type === "divider";
    if (split) groups.push({ title: b.type === "heading" ? b.text : "", md: b.type === "heading" ? b.md ?? b.text : "", blocks: [] });
    else if (!(hasH2 && b.type === "divider" && !groups.at(-1)!.blocks.length)) groups.at(-1)!.blocks.push(b);
  }
  // Without H2s, the first divider-cut chunk is the intro only when it is short.
  let intro = groups[0].blocks;
  let rest = groups.slice(1);
  if (!hasH2 && !rest.length) { const firstPara = intro.findIndex(b => b.type === "paragraph"); const head = intro.slice(0, Math.max(1, firstPara + 1)); rest = intro.length > head.length + 1 ? [{ title: "", md: "", blocks: intro.slice(head.length) }] : []; intro = rest.length ? head : intro; }
  const anchors = new Set<string>();
  const sections = rest.map((g, index) => {
    const numbered = g.title.match(/^(\d{1,2})[.)]\s+(.+)$/);
    const title = (numbered ? numbered[2] : g.title).replace(EMOJI, "").trim();
    let body = g.blocks.filter(b => !(b.type === "divider"));
    let desc = "";
    const first = body[0];
    if (first?.type === "paragraph" && first.text.length <= 200 && body.length > 1 && !first.links.length) { desc = first.text; body = body.slice(1); }
    const titleEm = emphOf(g.md).replace(/^(\d{1,2})[.)]\s+/, "").replace(EMOJI, "").trim();
    return { sid: sectionSid(page.ref, index, g.title), index, title, titleEm: titleEm.includes("**") ? titleEm : title, eyebrow: numbered ? numbered[1].padStart(2, "0") : "", desc, blocks: body, items: itemsOf(body), anchor: uniqueSlug(title || `section-${index + 1}`, anchors, `section-${index + 1}`) };
  });
  return { intro, sections };
}

// Layer source ids stay short whatever the page ref (a Notion export path can be long).
const pid = (ref: string) => `p${hashId(ref)}`;

// ---------- shape ----------
type Shape = { n: number; paras: number; text: number; images: string[]; lists: BlockOf<"list">[]; tables: BlockOf<"table">[]; toggles: BlockOf<"toggle">[]; quotes: BlockOf<"quote">[]; callouts: BlockOf<"callout">[];
  embeds: BlockOf<"embed">[]; pages: BlockOf<"page">[]; dbs: BlockOf<"database">[]; codes: BlockOf<"code">[]; columns: BlockOf<"columns">[]; links: DocLink[]; linkLines: number; other: number };
function shapeOf(blocks: DocBlock[]): Shape {
  const s: Shape = { n: blocks.length, paras: 0, text: 0, images: [], lists: [], tables: [], toggles: [], quotes: [], callouts: [], embeds: [], pages: [], dbs: [], codes: [], columns: [], links: [], linkLines: 0, other: 0 };
  const walk = (list: DocBlock[], top: boolean) => {
    for (const b of list) {
      switch (b.type) {
        case "paragraph": s.paras++; s.text += b.text.length; s.links.push(...b.links);
          // A line that is only links reads as buttons.
          if (b.links.length && b.links.reduce((n, l) => n + l.text.length, 0) >= b.text.replace(/\s/g, "").length * .8) s.linkLines++;
          break;
        case "image": s.images.push(b.src); break;
        case "list": s.lists.push(b); s.text += plainOf([b]).length; break;
        case "table": s.tables.push(b); break;
        case "toggle": if (top) s.toggles.push(b); break;
        case "quote": s.quotes.push(b); s.text += b.text.length; break;
        case "callout": s.callouts.push(b); s.text += b.text.length; break;
        case "embed": s.embeds.push(b); break;
        case "page": s.pages.push(b); break;
        case "database": s.dbs.push(b); break;
        case "code": s.codes.push(b); break;
        case "columns": s.columns.push(b); walk(b.columns.flat(), false); break;
        case "heading": break;
        default: s.other++;
      }
    }
  };
  walk(blocks, true);
  return s;
}

// ---------- candidates ----------
export type Candidate = { kind: LayoutKind; score: number; reason: string };
export type BuildCtx = { page: DocPage; source: DocSource; href: (ref: string) => string; position: number; total: number; images: (src: string) => string; seed?: number; landing?: boolean };

// ---- source text that does not belong on an intro page as it is ----
// A code block of commands with `# comment` lines → one item per comment (title) and its commands.
export function codeItems(code: string): { title: string; body: string }[] {
  const out: { title: string; body: string[] }[] = [];
  for (const line of code.split("\n")) {
    const comment = line.match(/^\s*(?:#|\/\/)(?!!)\s?(.*)$/);
    if (comment && comment[1].trim()) out.push({ title: comment[1].trim().replace(/^[-–—:]\s*/, ""), body: [] });
    else if (line.trim() && out.length) out.at(-1)!.body.push(line);
  }
  return out.filter(g => g.body.length).map(g => ({ title: g.title.charAt(0).toUpperCase() + g.title.slice(1), body: g.body.join("\n") }));
}
const isTree = (code: string) => /[├└│]──|^\s*[|`]--/m.test(code);
// The top entries of a folder tree, with their trailing comments: "scripts/ — helper scripts".
function treeEntries(code: string): string[] {
  return code.split("\n").flatMap(line => {
    const m = line.match(/^[├└]──\s+(\S+)\s*(?:#\s*(.*))?$/) ?? line.match(/^[|`]--\s+(\S+)\s*(?:#\s*(.*))?$/);
    return m ? [`${m[1]}${m[2] ? ` — ${m[2].trim()}` : ""}`] : [];
  });
}
// The opening sentences of a section's text, as a short summary.
function summaryOf(blocks: DocBlock[], max = 200): string {
  const text = blocks.filter(b => b.type === "paragraph").map(b => (b as BlockOf<"paragraph">).md).join(" ");
  const sentences = emphOf(text).split(/(?<=[.!?。]|[다요죠]\.)\s+/);
  let out = "";
  for (const sentence of sentences) { if ((out + " " + sentence).trim().length > max) break; out = `${out} ${sentence}`.trim(); }
  return out || (emphOf(text).length > max ? `${emphOf(text).slice(0, max - 1)}…` : emphOf(text));
}

// Styles vary by section, but deterministically: the same document and seed give the same site;
// "다른 배치 보기" changes only the seed.
const hashNum = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const pickFor = <T,>(key: string, seed: number | undefined, list: readonly T[]): T => list[hashNum(`${key}|${seed ?? 0}`) % list.length];

const kw = (title: string, words: RegExp) => words.test(title.toLowerCase());
const PRICE = /(₩|\$|€|원|\/\s*월|\/\s*mo|무료|free)/i;
const YEAR = /^(19|20)\d{2}(\.\d{1,2})?\b/;
const NUMBER_LEAD = /^\**\s*([+\-]?[\d][\d,.]*)\s*([%+]|[^\s\d*]{0,4})\**\s*(.*)$/;
// "**Title** body", "Title: body" or "Title — body" → title and body.
const listLead = (text: string) => { const m = text.match(/^\*\*(.+?)\*\*\s*[:：\-–—]?\s*(.*)$/) ?? text.match(/^([^:：]{1,40})[:：]\s+(.+)$/) ?? text.match(/^(.{1,48}?)\s+[—–-]{1,2}\s+(.+)$/); return m ? { title: m[1].trim(), body: m[2].trim() } : { title: text, body: "" }; };

export function candidatesFor(section: Section, ctx: Pick<BuildCtx, "position" | "total" | "landing">): Candidate[] {
  const s = shapeOf(section.blocks), items = section.items, title = section.title;
  const out: Candidate[] = [];
  const add = (kind: LayoutKind, score: number, reason: string) => { if (score > 0) out.push({ kind, score, reason }); };
  const onlyItems = items.length >= 2;
  const avgItemText = items.length ? items.reduce((a, i) => a + i.text.length, 0) / items.length : 0;
  const itemsWithImage = items.filter(i => i.image).length;
  const qItems = items.filter(i => /[?？]\s*$/.test(i.title)).length;
  const list = s.lists[0];
  const listItems = list?.items ?? [];

  // FAQ
  if (s.toggles.length >= 2) add("faq", .95, `토글 ${s.toggles.length}개가 질문과 답이에요`);
  else if (onlyItems && qItems / items.length >= .6) add("faq", .9, `물음표로 끝나는 소제목 ${qItems}개`);
  else if (kw(title, /faq|자주\s*묻는|질문|q\s*&\s*a/) && (onlyItems || s.toggles.length)) add("faq", .85, "제목이 자주 묻는 질문이에요");
  // Timeline / history
  const yearItems = onlyItems ? items.filter(i => YEAR.test(i.title)).length : listItems.filter(i => YEAR.test(i.text)).length;
  if (yearItems >= 3) add("steps", .9, `연도로 시작하는 항목 ${yearItems}개 → 연혁`);
  // Numbers
  const numItems = onlyItems ? items.filter(i => NUMBER_LEAD.test(i.title) && i.title.length <= 24) : [];
  const numList = listItems.filter(i => NUMBER_LEAD.test(i.text) && /^\**\s*[+\-]?\d/.test(i.text) && i.text.length <= 60);
  if ((numItems.length >= 2 && numItems.length === items.length) || (numList.length >= 2 && numList.length === listItems.length && listItems.length <= 6 && s.paras <= 1)) add("stats", .88, "굵은 숫자로 시작하는 짧은 항목들 → 숫자 섹션");
  // Pricing
  const priceTable = s.tables.find(t => t.rows.some(r => r.some(c => PRICE.test(c))) || t.head.some(h => PRICE.test(h)));
  const priceItems = onlyItems ? items.filter(i => PRICE.test(i.text.split("\n")[0] ?? "") || PRICE.test(i.title)).length : 0;
  if (priceItems >= 2 && priceItems === items.length) add("pricing", .9, `가격이 적힌 항목 ${priceItems}개 → 요금제 카드`);
  if (priceTable && kw(title, /요금|가격|플랜|pricing|price|plan/)) add("pricing", .82, "가격 표 → 요금제 카드");
  // Steps
  if (list?.ordered && listItems.length >= 3 && listItems.length <= 10 && s.paras <= 1 && yearItems < 3) add("steps", .8, `번호 목록 ${listItems.length}개 → 진행 단계`);
  if (onlyItems && items.every(i => /^(step|단계)?\s*\d{1,2}[.)]?\s/i.test(i.title)) && yearItems < 3) add("steps", .85, "번호 붙은 소제목 → 진행 단계");
  if (kw(title, /절차|과정|진행|단계|process|how it works|step/) && (list?.ordered || onlyItems)) add("steps", .78, "제목이 진행 과정이에요");
  // Tables
  if (s.tables.length && !priceTable) add("table", s.paras <= 2 ? .8 : .55, "표 → 표 섹션");
  if (priceTable) add("table", .6, "가격 표를 그대로 표로");
  // Quotes → reviews / quote
  const cited = s.quotes.filter(q => q.cite);
  if (s.quotes.length >= 2) add("reviews", cited.length >= 2 ? .9 : .75, `인용 ${s.quotes.length}개 → 후기 카드`);
  else if (s.quotes.length === 1 && s.paras <= 1 && !onlyItems) add("quote", .82, "인용 한 개 → 큰 인용");
  if (kw(title, /후기|리뷰|testimonial|review|고객의 소리/) && onlyItems) add("reviews", .8, "제목이 후기예요");
  // Media
  const imageOnly = s.images.length >= 3 && s.paras <= 1 && !onlyItems && !s.lists.length;
  if (imageOnly && kw(title, /파트너|고객사|클라이언트|협력|partner|client|logo|brand/)) add("logos", .9, "로고 이미지 모음 → 파트너 로고");
  if (imageOnly) add("gallery", .85, `이미지 ${s.images.length}장 → 갤러리`);
  const video = s.embeds.find(e => e.provider === "youtube" || e.provider === "vimeo");
  if (video) add("video", s.paras <= 2 && !onlyItems ? .9 : .6, "영상 링크 → 영상 섹션");
  const map = s.embeds.find(e => e.provider === "map");
  const address = /(시|도|군|구)\s+\S+(로|길|동)\s*\d|주소|address/i.test(plainOf(section.blocks));
  if (map || (kw(title, /오시는\s*길|위치|찾아오|location|contact|map|매장/) && address)) add("location", .88, "지도 · 주소 → 오시는 길");
  // People
  if (onlyItems && itemsWithImage === items.length && avgItemText <= 60) add("team", kw(title, /팀|사람|구성원|멤버|team|people|member/) ? .92 : .7, "사진 + 이름 + 직함 → 팀 소개");
  // Cards / split / tabs
  if (onlyItems && items.length <= 12) {
    if (itemsWithImage && avgItemText > 160 && items.length <= 6) add("split", .8, "사진과 긴 글이 짝 → 이미지 + 글 분할");
    else add("cards", .72 + Math.min(.1, items.length * .015), `같은 모양 소제목 ${items.length}개 → 카드`);
    if (avgItemText > 160 && avgItemText <= 300 && items.length <= 6 && !itemsWithImage) add("tabs", .6, "소제목마다 내용이 길어요 → 탭");
  }
  if (!onlyItems && s.images.length === 1 && s.paras >= 1 && s.text <= 900 && !s.tables.length && !s.dbs.length) add("split", .78, "사진 한 장 + 글 → 이미지 + 글 분할");
  // Bullet features
  if (!onlyItems && list && !list.ordered && listItems.length >= 3 && listItems.length <= 12 && s.paras <= 1 && listItems.every(i => i.text.length <= 140) && listItems.filter(i => /^\*\*|[:：]/.test(i.md)).length >= listItems.length * .6) add("cards", .74, "굵은 제목이 달린 목록 → 카드");
  // Short keywords (or many logos) → a running band.
  const shortList = !!list && !list.ordered && listItems.length >= 6 && listItems.every(i => i.text.length <= 18 && !i.children.length);
  const shortItems = items.length >= 6 && items.every(i => i.title.length <= 18 && i.text.length <= 30);
  if ((shortList || shortItems) && s.paras <= 1 && !s.images.length) add("marquee", .8, "짧은 키워드 여러 개 → 흐르는 띠");
  if (s.images.length >= 8 && s.paras <= 1 && !onlyItems) add("marquee", kw(title, /파트너|고객사|클라이언트|협력|partner|client|logo|brand/) ? .93 : .68, "이미지가 많아요 → 흐르는 로고 띠");
  // A notice with dates or an offer → an event strip.
  const notice = s.callouts[0];
  if (notice && s.n <= 3 && /이벤트|할인|세일|마감|오픈|모집|선착순|기간|무료|event|sale|launch|until|\d{1,2}[./월]\s?\d{1,2}/i.test(`${notice.title} ${notice.text} ${plainOf(notice.children)}`)) add("promo", .9, "기간 · 이벤트 콜아웃 → 이벤트 띠");
  // Columns written side by side → a layout with one cell per column.
  if (s.columns[0] && s.columns[0].columns.length >= 2 && s.n <= 3) add("section", .9, `열 ${s.columns[0].columns.length}개 → 나란히 칸 레이아웃`);
  // A list of links ("Related", "Docs", "See also") → link cards that open each page.
  const linkedItems = listItems.filter(i => linksFromMd(i.md).length > 0).length;
  if (list && listItems.length >= 2 && linkedItems / listItems.length >= .6 && listItems.every(i => i.text.length <= 160) && s.paras <= 1) add("cards", .87, `링크 ${linkedItems}개 → 눌러서 이동하는 링크 카드`);
  // Child pages and databases
  if (s.dbs.length) add("board", .9, "데이터베이스 → 목록");
  if (s.pages.length >= 2) add("cards", .86, `하위 페이지 ${s.pages.length}개 → 페이지 카드`);
  // Callout / CTA / code
  if (s.callouts.length && s.n <= 2 && !onlyItems) add("callout", .85, "콜아웃 → 강조 박스");
  // On an intro page, source text is turned into intro sections; elsewhere code stays code.
  const groups = s.codes.flatMap(c => codeItems(c.code));
  if (ctx.landing) {
    if (groups.length >= 2 && !onlyItems) add("cards", .88, `주석 달린 명령 ${groups.length}개 → 기능 카드 · 명령은 자세히 보기에`);
    if (s.codes.length || s.tables.length > 0 && s.tables[0].rows.length > 6 || s.text > 600 || (onlyItems && avgItemText > 300)) add("brief", .7, "긴 원문 → 요약 · 핵심 포인트 · 자세히 보기");
    if (s.codes.length && s.n <= 3 && !onlyItems) add("code", .3, "코드 블록 그대로");
  } else if (s.codes.length && s.n <= 3 && !onlyItems) add("code", .8, "코드 블록 → 코드");
  const nearEnd = ctx.position >= ctx.total - 2;
  if (s.linkLines >= 1 && s.links.length <= 2 && s.text <= 260 && !onlyItems && !s.images.length && !s.lists.length && !s.tables.length) add("cta", nearEnd || kw(title, /문의|연락|시작|신청|contact|start|join|가입|상담/) ? .86 : .62, "짧은 글 + 링크 → 가입 · 문의 유도");
  if (kw(title, /문의|연락|contact|상담/) && !onlyItems && s.text <= 400 && !map && !address) add("cta", .8, "제목이 문의예요");
  // Prose is always possible and wins when nothing else is sure.
  add("prose", ctx.landing ? .45 : .5, "글 본문 그대로");
  return out.sort((a, b) => b.score - a.score).filter((c, i, all) => all.findIndex(x => x.kind === c.kind) === i);
}

// ---------- filling ----------
const cut = (s: string, max: number) => { const t = s.replace(/\s+\n/g, "\n").trim(); return t.length <= max ? t : `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`; };
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, " ").trim();
function fitValue(field: Field, value: unknown): unknown {
  switch (field.type) {
    case "text": return typeof value === "string" ? cut(value, field.max) : value;
    case "image": return typeof value === "string" && validImageData(value) ? value : "";
    case "list": return Array.isArray(value) ? value.slice(0, field.max).map(item => fitItem(field.item, item as Config)) : value;
    default: return value;
  }
}
const fitItem = (fields: Field[], item: Config): Config => Object.fromEntries(Object.entries(item).map(([k, v]) => { const f = fields.find(x => x.key === k); return [k, f ? fitValue(f, v) : v]; }));
function fit(spec: BlockSpec, config: Config): Config {
  const fields = allFields(spec);
  return Object.fromEntries(Object.entries(config).filter(([k]) => fields.some(f => f.key === k)).map(([k, v]) => [k, fitValue(fields.find(f => f.key === k)!, v)]));
}
export function blockNode(kind: string, content: Config, preset?: string): LayoutNode {
  const spec = specOf(kind)!;
  const presetConfig = preset ? spec.presets.find(p => p.key === preset)?.config ?? {} : {};
  const node = newLayoutNode(kind as LayoutKind);
  return { ...node, block: fit(spec, { ...spec.defaults(), ...presetConfig, ...content }) };
}
// Emphasis markers must not be cut in half: a title too long keeps its words and drops the markers.
const cutEm = (text: string, max: number) => text.length <= max ? text : cut(text.replace(/\*\*(.+?)\*\*/g, "$1"), max);
const head = (s: Section) => ({ eyebrow: s.eyebrow, title: cutEm(s.titleEm, 80), desc: s.desc, more: "" });
const img = (ctx: BuildCtx, src: string) => { const real = ctx.images(src); return validImageData(real) ? real : ""; };
const itemBody = (it: Item) => oneLine(it.text);

function linkTarget(href: string, ctx: BuildCtx): string {
  if (href.startsWith("page:")) return ctx.href(href.slice(5));
  if (/^(https?:|mailto:|tel:|#|\/)/.test(href)) return href;
  return "";
}
// Rewrites links to other source pages inside Markdown to their site paths.
const mdLinks = (md: string, ctx: BuildCtx) => md.replace(/\]\(page:([^)\s]+)\)/g, (_, ref: string) => `](${ctx.href(ref)})`).replace(/!\[([^\]]*)\]\((bundle:[^)\s]+)\)/g, (_, alt: string, src: string) => `![${alt}](${ctx.images(src)})`);

export function sectionMarkdown(blocks: DocBlock[], ctx: BuildCtx): string {
  return mdLinks(toMarkdown(blocks, ref => ctx.href(ref)), ctx);
}

export function buildSection(section: Section, kind: LayoutKind, ctx: BuildCtx): LayoutNode {
  const s = shapeOf(section.blocks), items = section.items, list = s.lists[0];
  const pick = <T,>(options: readonly T[]) => pickFor(section.sid, ctx.seed, options);
  const links: Record<string, string> = {};
  const link = (key: string, href: string | undefined) => { const t = href ? linkTarget(href, ctx) : ""; if (t) links[key] = t; };
  // Long or technical source text behind a part, opened as a modal ("자세히 보기").
  const details: Record<string, string> = {};
  const detail = (key: string, md: string) => { if (md.trim()) details[key] = md.slice(0, 20000); };
  let node: LayoutNode;
  switch (kind) {
    case "faq": {
      const qa = s.toggles.length >= 2 ? s.toggles.map(t => ({ q: oneLine(t.summary), a: plainOf(t.children) })) : items.length ? items.map(i => ({ q: i.title, a: i.text })) : (list?.items ?? []).map(i => ({ q: listLead(i.text).title, a: listLead(i.text).body || plainOf(i.children) }));
      node = blockNode("faq", { ...head(section), title: section.title || "자주 묻는 질문", items: qa.length ? qa : [{ q: section.title, a: plainOf(section.blocks) }] }, qa.length > 6 ? pick(["numbered", "cards"]) : pick(qa.length >= 4 ? ["split", "cards", "numbered", "two"] : ["split", "cards", "numbered"]));
      break;
    }
    case "steps": {
      const yearly = (items.length ? items.map(i => i.title) : (list?.items ?? []).map(i => i.text)).filter(t => YEAR.test(t)).length >= 3;
      const rows = items.length >= 2
        ? items.map((it, i) => { const y = it.title.match(YEAR)?.[0]; return { label: y ?? `STEP ${String(i + 1).padStart(2, "0")}`, title: y ? it.title.slice(y.length).replace(/^[\s.:–—-]+/, "") || it.title : it.title.replace(/^(step|단계)?\s*\d{1,2}[.)]?\s*/i, ""), body: itemBody(it), icon: "" }; })
        : (list?.items ?? []).map((li, i) => { const y = li.text.match(YEAR)?.[0]; const lead = listLead(y ? li.text.slice(y.length).replace(/^[\s.:–—-]+/, "") : li.text); return { label: y ?? `STEP ${String(i + 1).padStart(2, "0")}`, title: lead.title, body: lead.body || plainOf(li.children), icon: "" }; });
      node = blockNode("steps", { ...head(section), items: rows, icons: false }, yearly ? "years" : rows.length <= 4 ? pick(["row", "cards", "timeline"]) : rows.length <= 8 ? pick(["cards", "timeline"]) : "timeline");
      if (yearly) node = { ...node, block: { ...node.block, eyebrow: section.eyebrow || "HISTORY", title: section.title || "걸어온 길" } };
      break;
    }
    case "stats": {
      const src = items.length >= 2 ? items.map(i => ({ lead: i.title, rest: i.text })) : (list?.items ?? []).map(i => ({ lead: i.text, rest: "" }));
      const rows = src.map(({ lead, rest }) => { const m = lead.replace(/\*\*/g, "").match(NUMBER_LEAD); return { value: m?.[1] ?? lead, unit: m?.[2] ?? "", label: oneLine(m?.[3] || rest || ""), icon: "" }; });
      node = blockNode("stats", { ...head(section), items: rows, columns: Math.min(4, rows.length) }, pick(["cards", "plain", "dark"]));
      break;
    }
    case "pricing": {
      let plans: Config[] = [];
      if (items.length >= 2) plans = items.map(it => {
        const lines = it.text.split("\n").map(l => l.trim()).filter(Boolean);
        const priceLine = lines.find(l => PRICE.test(l)) ?? "";
        const [price, period] = priceLine.split(/\s*(?=\/)/);
        const featureList = it.blocks.find((b): b is BlockOf<"list"> => b.type === "list");
        return { name: it.title.replace(/\s*[(（].*$/, ""), price: oneLine(price ?? ""), period: period ?? "", desc: lines.find(l => l !== priceLine && !featureList?.items.some(f => f.text === l)) ?? "", features: (featureList?.items ?? []).map(f => f.text.replace(/,/g, " ")).join(", "), button: it.links[0]?.text ?? "시작하기", featured: /추천|인기|best|popular|★/i.test(it.title + it.text), badge: /추천|recommended/i.test(it.title + it.text) ? "추천" : "" };
      });
      else if (s.tables[0]) {
        const t = s.tables[0];
        plans = t.head.slice(1).map((name, ci) => ({ name, price: t.rows.find(r => r.some(c => PRICE.test(c)))?.[ci + 1] ?? "", period: "", desc: "", features: t.rows.filter(r => !r.some(c => PRICE.test(c))).map(r => `${r[0]} ${r[ci + 1] ?? ""}`.trim().replace(/,/g, " ")).join(", "), button: "선택하기", featured: ci === 1, badge: ci === 1 ? "추천" : "" }));
      }
      node = blockNode("pricing", { ...head(section), items: plans.slice(0, 4), toggle: false });
      items.forEach((it, i) => link(`items:${i}`, it.links[0]?.href));
      break;
    }
    case "table": {
      const t = s.tables[0];
      node = blockNode("table", { ...head(section), columns: t.head.map(h => h.replace(/,/g, " ")).join(", "), rows: t.rows.map(r => ({ cells: t.head.map((_, i) => (r[i] ?? "").replace(/,/g, " ")).join(", ") })), style: "line", highlight: 0 }, pick(["line", "striped", "cards"]));
      break;
    }
    case "reviews": {
      const rows = s.quotes.length >= 2 ? s.quotes.map(q => ({ name: q.cite.split(/[,·|/]/)[0]?.trim() || "고객", meta: q.cite.split(/[,·|/]/).slice(1).join(" · ").trim(), text: q.text, rating: 5, image: "" }))
        : items.map(it => ({ name: it.title, meta: "", text: it.text, rating: 5, image: it.image ? img(ctx, it.image) : "" }));
      node = blockNode("reviews", { ...head(section), items: rows, summary: false, score: "", count: "", stars: false, columns: Math.min(3, rows.length) }, pick(rows.length >= 4 ? ["grid", "slider", "quote"] : ["grid", "quote"]));
      node = { ...node, block: { ...node.block, summary: false } };
      break;
    }
    case "quote": {
      const q = s.quotes[0];
      const [cite, role] = (q?.cite ?? "").split(/\s*[,·|]\s*/);
      node = blockNode("quote", { text: q?.text ?? plainOf(section.blocks), cite: cite ?? "", role: role ?? "" }, pick(["center", "left", "center"]));
      break;
    }
    case "gallery": node = blockNode("gallery", { ...head(section), items: section.blocks.filter((b): b is BlockOf<"image"> => b.type === "image").map(b => ({ image: img(ctx, b.src), caption: b.alt })), columns: s.images.length <= 4 ? s.images.length : s.images.length % 3 === 0 ? 3 : 4, captions: section.blocks.some(b => b.type === "image" && !!b.alt) }, pick(["grid", "masonry", "wide"])); break;
    case "logos": node = blockNode("logos", { ...head(section), items: section.blocks.filter((b): b is BlockOf<"image"> => b.type === "image").map(b => ({ name: b.alt || "", image: img(ctx, b.src) })), columns: Math.min(6, Math.max(3, s.images.length)) }, pick(["box", "plain", "line"])); break;
    case "video": {
      const v = s.embeds.find(e => e.provider === "youtube" || e.provider === "vimeo")!;
      const id = youtubeId(v.url);
      node = blockNode("video", { eyebrow: section.eyebrow, title: section.title || v.title, desc: section.desc || oneLine(plainOf(section.blocks.filter(b => b.type === "paragraph"))), cta: "", poster: id ? `https://img.youtube.com/vi/${id}/maxresdefault.jpg` : "", autoText: "" }, pick(["contained", "split"]));
      link("play", v.url);
      break;
    }
    case "location": {
      const text = plainOf(section.blocks);
      const line = (re: RegExp) => text.split("\n").find(l => re.test(l))?.replace(/^[^:：]*[:：]\s*/, "").trim() ?? "";
      node = blockNode("location", { ...head(section), title: section.title || "오시는 길", address: line(/주소|address|(시|도|구)\s+\S+(로|길)/i), phone: line(/전화|tel|phone|\d{2,3}-\d{3,4}-\d{4}/i), hours: line(/시간|hours|영업|운영/i), transit: text.split("\n").filter(l => /지하철|버스|역|출구|주차|subway|bus|parking/i.test(l)).join("\n"), branches: [], mapNote: "" }, pick(["left", "top"]));
      const map = s.embeds.find(e => e.provider === "map"); link("map", map?.url);
      break;
    }
    case "team": node = blockNode("team", { ...head(section), items: items.map(it => ({ name: it.title, role: oneLine(it.text.split("\n")[0] ?? ""), bio: oneLine(it.text.split("\n").slice(1).join(" ")), image: img(ctx, it.image) })), columns: Math.min(4, items.length), bio: items.some(it => it.text.split("\n").length > 1) }, pick(["grid", "circle"])); break;
    case "split": {
      const rows = items.length >= 2
        ? items.map(it => ({ eyebrow: it.emoji, title: it.title, body: oneLine(plainOf(it.blocks.filter(b => b.type !== "image"))), cta: it.links[0]?.text ?? "", image: img(ctx, it.image) }))
        : [{ eyebrow: section.eyebrow, title: section.title, body: oneLine(plainOf(section.blocks.filter(b => b.type !== "image"))), cta: s.links[0]?.text ?? "", image: img(ctx, s.images[0] ?? "") }];
      node = blockNode("split", { rows }, pick(rows.length > 1 ? ["zigzag", "bigphoto", "boxed", "left"] : ["left", "bigphoto", "boxed"]));
      if (rows.length === 1) node = { ...node, block: { ...node.block, side: pick(["left", "right"]), alternate: false } };
      (items.length >= 2 ? items.map(i => i.links[0]?.href) : [s.links[0]?.href]).forEach((h, i) => link(`rows:${i}`, h));
      break;
    }
    case "tabs": node = blockNode("tabs", { ...head(section), items: items.map(it => ({ label: it.title, title: it.title, body: itemBody(it), image: img(ctx, it.image) })), panel: items.some(i => i.image) ? "media" : "text" }, pick(items.some(i => i.image) ? ["underline", "pill", "vertical"] : ["box", "pill", "underline"])); break;
    case "board": {
      const db = s.dbs[0];
      const dateCol = db.columns.find(c => /date|날짜|일자|게시|작성/i.test(c));
      const tagCol = db.columns.find(c => /tag|태그|분류|카테고리|category|status|상태|type|유형/i.test(c));
      const tags = [...new Set(db.rows.map(r => tagCol ? (r.props[tagCol] ?? "").split(",")[0].trim() : "").filter(Boolean))].slice(0, 6);
      const style = db.view === "gallery" || db.rows.some(r => r.cover) ? "gallery" : db.view === "table" && db.columns.length > 2 ? "table" : "list";
      node = blockNode("board", { eyebrow: section.eyebrow, title: section.title || db.title, desc: section.desc, more: "", items: db.rows.slice(0, 12).map(r => ({ title: r.title, tag: tagCol ? (r.props[tagCol] ?? "").split(",")[0].trim() : "", date: dateCol ? (r.props[dateCol] ?? "").slice(0, 10).replace(/-/g, ".") : "", image: r.cover ? img(ctx, r.cover) : "" })),
        style, categories: tags.length > 1 ? ["전체", ...tags].join(", ") : "", search: db.rows.length > 8, pagination: db.rows.length > 12, number: style === "table", views: false, labels: ["번호", "제목", dateCol ? "날짜" : "", "조회"].filter(Boolean).join(", ") }, style);
      db.rows.slice(0, 12).forEach((r, i) => link(`items:${i}`, `page:${r.ref}`));
      break;
    }
    case "callout": {
      const c = s.callouts[0];
      node = blockNode("callout", { icon: c.icon || { note: "📝", tip: "💡", info: "ℹ️", warning: "⚠️", danger: "⛔" }[c.tone], title: c.title || section.title, body: [c.text, plainOf(c.children)].filter(Boolean).join("\n"), cta: s.links[0]?.text ?? "", tone: c.tone }, pick(["soft", "line", "solid"]));
      link("cta", s.links[0]?.href);
      break;
    }
    case "code": { const c = s.codes[0]; node = blockNode("code", { title: section.title, lang: c.lang, code: c.code }, "dark"); break; }
    case "cta": {
      const ls = s.links;
      // Band on 베이스 by default; the band's filled button is the page's one 포인트 CTA.
      const look = pick(["band", "band", "banner", "split", "boxed"]);
      const preset = ctaPresets.find(p => p.key === look)?.config ?? {};
      // The band's text is the section's words without the link labels (those become the buttons).
      const words = ls.reduce((text, l) => text.split(l.text).join(""), plainOf(section.blocks.filter(b => b.type === "paragraph")));
      node = { ...newLayoutNode("cta"), cta: { ...withCtaDefaults(undefined), ...preset, eyebrow: cut(section.eyebrow, 40), title: cut(section.title || "지금 시작해 보세요", 80), text: cut(oneLine([section.desc, words].filter(Boolean).join(" ")), 200), primary: cut(ls[0]?.text ?? "", 24), secondary: cut(ls[1]?.text ?? "", 24), contacts: [], countdown: false, image: "" } };
      link("primary", ls[0]?.href); link("secondary", ls[1]?.href);
      break;
    }
    case "cards": {
      let cards: CardItem[] = [];
      const pages = s.pages;
      if (pages.length >= 2 && items.length < 2) {
        cards = pages.map(p => { const target = ctx.source.pages[p.ref]; const first = target?.blocks.find((b): b is BlockOf<"paragraph"> => b.type === "paragraph"); return { title: cut(`${p.icon ? `${p.icon} ` : ""}${p.title}`, 60), text: cut(oneLine(first?.text ?? ""), 160), tag: "", value: "", icon: "", image: img(ctx, target?.cover || (target ? firstImage(target.blocks) : "")) }; });
        pages.forEach((p, i) => link(`card:${i}`, `page:${p.ref}`));
      } else if (items.length >= 2) {
        cards = items.map(it => ({ title: cutEm(`${it.emoji ? `${it.emoji} ` : ""}${it.titleEm}`, 60), text: cutEm(oneLine(it.textEm), 160), tag: "", value: "", icon: "", image: img(ctx, it.image) }));
        items.forEach((it, i) => link(`card:${i}`, it.links[0]?.href));
      } else if (list) {
        cards = list.items.map(li => {
          const first = linksFromMd(li.md)[0];
          // "[Guide](guide.md) — how to start": the link text is the title, the rest explains it.
          const lead = first && li.text.startsWith(first.text) ? { title: first.text, body: li.text.slice(first.text.length).replace(/^[\s:：—–-]+/, "") } : listLead(li.text);
          return { title: cut(lead.title, 60), text: cut(lead.body || plainOf(li.children), 160), tag: "", value: "", icon: "", image: "" };
        });
        list.items.forEach((li, i) => link(`card:${i}`, linksFromMd(li.md)[0]?.href));
      } else if (s.codes.length) {
        // Commands with comments: each comment is a feature, its exact commands wait in the card's modal.
        const groups = s.codes.flatMap(c => codeItems(c.code).map(g => ({ ...g, lang: c.lang || "bash" })));
        cards = groups.map(g => ({ title: cut(g.title, 60), text: cut(g.body.split("\n")[0].trim(), 160), tag: "", value: "", icon: "", image: "" }));
        groups.forEach((g, i) => detail(`card:${i}`, `### ${g.title}\n\n\`\`\`${g.lang}\n${g.body}\n\`\`\``));
      }
      // A card whose source runs longer than the card shows (or holds code, lists, tables) opens the rest.
      if (items.length >= 2 && !(pages.length >= 2)) items.forEach((it, i) => { if (it.text.length > 160 || it.blocks.some(b => b.type === "code" || b.type === "list" || b.type === "table")) detail(`card:${i}`, `### ${it.title}\n\n${sectionMarkdown(it.blocks, ctx)}`); });
      const withImages = cards.filter(c => c.image).length;
      const n = cards.length;
      const columns = n === 2 || n === 4 ? n : n >= 5 && n <= 6 ? 3 : Math.min(4, Math.max(1, n));
      // Photo cards: a grid, a staggered grid, titles over the photo, or a slider for many.
      // Text cards: boxed or outlined grids, or a list when the texts run long.
      const look = withImages ? pick(n > 6 ? ["slider", "grid", "stagger"] : n >= 3 ? ["grid", "stagger", "overlay"] : ["grid", "overlay"])
        : pick(cards.some(c => c.text.length > 110) ? ["list", "grid"] : ["grid", "grid", "list"]);
      const preset = cardsPresets.find(p => p.key === look)?.config ?? {};
      node = { ...newLayoutNode("cards"), cards: { ...withCardsDefaults(undefined), ...preset, eyebrow: cut(section.eyebrow, 40), title: cutEm(section.titleEm, 80), desc: cut(section.desc, 200), more: "",
        headAlign: pick(n > 3 ? ["split", "start", "center"] : ["start", "center"]), columns: look === "list" ? 1 : look === "slider" ? Math.min(4, Math.max(3, columns)) : columns, mobileMode: look === "slider" || n > 4 ? "swipe" : "stack",
        media: withImages ? (look === "overlay" ? "background" : look === "list" ? "left" : "top") : "none", card: withImages ? "none" : pick(["subtle", "outline"]), meta: false, items: cards.slice(0, 12) } };
      break;
    }
    case "marquee": {
      // Short keywords (or many logos) running as a band.
      const logos = s.images.length >= 8;
      const words = logos ? [] : (items.length >= 6 ? items.map(i => i.title) : (list?.items ?? []).map(i => i.text)).map(t => oneLine(t)).filter(Boolean);
      node = blockNode("marquee", { eyebrow: section.eyebrow, title: logos ? section.title : "", items: logos ? section.blocks.filter((b): b is BlockOf<"image"> => b.type === "image").map(b => ({ text: b.alt, image: img(ctx, b.src) })) : words.slice(0, 16).map(text => ({ text, image: "" })) },
        logos ? "logos" : pick(["keywords", "outline", "double", "band"]));
      break;
    }
    case "promo": {
      const c = s.callouts[0];
      const lines = [c?.title, c?.text, ...(c ? plainOf(c.children).split("\n") : [])].map(l => oneLine(l ?? "")).filter(Boolean);
      node = blockNode("promo", { badge: c?.icon || "EVENT", title: lines[0] ?? section.title, desc: lines.slice(1).join(" · "), cta: s.links[0]?.text ?? "", countdown: false, image: img(ctx, s.images[0] ?? "") }, pick(s.images.length ? ["split", "strip"] : ["strip", "split"]));
      node = { ...node, block: { ...node.block, countdown: false } };
      link("cta", s.links[0]?.href);
      break;
    }
    case "section": {
      // Side-by-side columns from the document (Notion columns) as a layout with one cell each.
      const cols = s.columns[0]?.columns ?? [];
      const layout = applyLayoutPreset(newLayoutNode("section"), cols.length >= 3 ? "three" : "two");
      const cells = layout.children.map((cell, i) => ({ ...cell, children: cols[i] ? [blockNode("prose", { title: "", eyebrow: "", desc: "", more: "", md: sectionMarkdown(cols[i], ctx) })] : [] }));
      const before = section.blocks.filter(b => b.type !== "columns");
      node = { ...layout, name: section.title || "레이아웃", children: cells };
      if (section.title || before.length) {
        // A heading above the columns goes in its own band-wide prose row.
        const lead = blockNode("prose", { ...head(section), md: sectionMarkdown(before, ctx) }, "wide");
        node = { ...node, children: [{ ...newLayoutNode("frame"), desktop: { ...newLayoutNode("frame").desktop, padding: [0, 0, 0, 0], height: 0 }, children: [lead] }, ...cells] };
      }
      break;
    }
    case "brief": {
      // An intro section for source text: summary, key points, and the full text in a modal.
      const tree = s.codes.find(c => isTree(c.code));
      const groups = s.codes.flatMap(c => codeItems(c.code));
      const points = (tree ? treeEntries(tree.code) : groups.length ? groups.map(g => g.title) : items.length ? items.map(i => i.titleEm) : (list?.items ?? []).map(i => emphOf(i.md || i.text)))
        .map(p => oneLine(p)).filter(p => p.length > 0 && p.length <= 90).slice(0, 5);
      const summary = section.desc ? section.desc : summaryOf(section.blocks);
      node = blockNode("brief", { ...head(section), desc: cutEm(summary, 200), points: points.map(label => ({ label })), cta: "자세히 보기" }, pick(["split", "split", "center", "card"]));
      if (!tree && !groups.length && !items.length) (list?.items ?? []).slice(0, 5).forEach((li, i) => link(`points:${i}`, linksFromMd(li.md)[0]?.href));
      detail("cta", `### ${section.title}\n\n${sectionMarkdown(section.blocks, ctx)}`);
      break;
    }
    default: {
      const long = plainOf(section.blocks).length > 1600;
      node = blockNode("prose", { ...head(section), md: sectionMarkdown(section.blocks, ctx) }, long ? pick(["article", "two"]) : pick(["article", "wide", "article"]));
      if (!section.title) node = { ...node, block: { ...node.block, title: "", desc: "" } };
    }
  }
  return { ...node, name: section.title ? cut(section.title, 40) : node.name, src: { id: section.sid }, anchor: section.anchor, ...(Object.keys(links).length ? { links } : {}), ...(Object.keys(details).length ? { details } : {}) };
}

// ---------- pages ----------
export type BuildOptions = {
  // Kinds the person chose for sections (by section id): honoured before anything else.
  overrides?: Record<string, string>;
  // Kinds an AI pass suggested; used when they are among the rule candidates.
  suggested?: Record<string, string>;
  // Copy an AI pass suggested for empty spots (page ref → hero eyebrow / summary).
  // `highlight` is the phrase of the page title to draw in 포인트 when the document stresses none.
  copy?: Record<string, { eyebrow?: string; summary?: string; highlight?: string }>;
  images?: (src: string) => string;
  menu?: "overlay" | "expand";
  // "다른 배치 보기": another seed draws other styles for the same document.
  seed?: number;
};

function pickKind(section: Section, ctx: BuildCtx, opts: BuildOptions): LayoutKind {
  const cands = candidatesFor(section, ctx);
  const want = opts.overrides?.[section.sid] ?? opts.suggested?.[section.sid];
  if (want && cands.some(c => c.kind === want)) return want as LayoutKind;
  return cands[0]?.kind ?? "prose";
}

export function pageKindOf(page: DocPage, source: DocSource): PageKind {
  const layout = (page.meta.layout ?? page.meta.type ?? "").toLowerCase();
  if (/landing|home|홈|랜딩/.test(layout)) return "landing";
  if (/doc|article|post|글|문서/.test(layout)) return "doc";
  if (page.ref === source.root) return "landing";
  const isRow = Object.values(source.pages).some(p => p.blocks.some(b => b.type === "database" && b.rows.some(r => r.ref === page.ref)));
  if (isRow) return "detail";
  const s = shapeOf(page.blocks);
  if ((s.dbs.length || s.pages.length >= 3) && s.text < 600) return "list";
  // A page whose sections mostly land on real blocks reads as a landing page; otherwise a document.
  const { sections } = cutPage(page);
  if (sections.length >= 3) {
    // Code blocks read as documentation, not as an intro page.
    const sure = sections.filter(sec => { const top = candidatesFor(sec, { position: sec.index, total: sections.length })[0]; return !!top && top.kind !== "code" && top.score >= .75; }).length;
    if (sure / sections.length >= .6) return "landing";
  }
  return "doc";
}

const SURFACES: SectionSurface[] = ["surface", "subtle"];
function numbered(node: LayoutNode, label: string): LayoutNode {
  if (node.cards && !node.cards.eyebrow && node.cards.title) return { ...node, cards: { ...node.cards, eyebrow: label } };
  if (node.block && typeof node.block.eyebrow === "string" && !node.block.eyebrow && typeof node.block.title === "string" && node.block.title && node.kind !== "promo") return { ...node, block: { ...node.block, eyebrow: label } };
  return node;
}
function paint(node: LayoutNode, surface: SectionSurface) {
  if (node.block && typeof node.block.surface === "string") return { ...node, block: { ...node.block, surface } };
  if (node.cards) return { ...node, cards: { ...node.cards, surface: surface as never } };
  return node;
}

// The hero title with its 포인트 words: the document's own emphasis, else the AI's chosen phrase.
function heroTitle(page: DocPage, highlight?: string): string {
  if (page.titleEm?.includes("**")) return page.titleEm;
  const phrase = highlight?.trim();
  if (!phrase || phrase === page.title.trim() || !page.title.includes(phrase)) return page.title;
  return page.title.replace(phrase, `**${phrase}**`);
}

function heroOf(page: DocPage, intro: DocBlock[], ctx: BuildCtx, opts: BuildOptions, siteName: string, firstAnchor = "", keywords: string[] = []): { nodes: LayoutNode[] } {
  const para = intro.find((b): b is BlockOf<"paragraph"> => b.type === "paragraph" && !(b.links.length === 1 && b.links[0].text === b.text));
  const linkLines = intro.flatMap(b => b.type === "paragraph" ? b.links : []).slice(0, 2);
  const image = img(ctx, page.cover || firstImage(intro));
  const callout = intro.find((b): b is BlockOf<"callout"> => b.type === "callout");
  const ai = opts.copy?.[page.ref];
  const hero = withHeroDefaults(undefined);
  const body = para?.text ?? ai?.summary ?? "";
  // Variants by what the page has: a cover → copy over the photo; an inline image → split; none →
  // big type on the neutral page, or a full 베이스 band with the title in 메인 (ai_surfer_club).
  const pick = <T,>(options: readonly T[]) => pickFor(`${page.ref}:hero`, ctx.seed, options);
  const look = page.cover && image ? "overlay" : image ? "split" : "color";
  const config = { ...hero, layout: look, media: "image", image, height: look === "split" ? "large" : "screen", mobileHeight: "large",
    align: look === "split" ? "start" : pick(["start", "center"]), scrim: pick(["gradient", "solid"]), mediaFirst: pick([true, false]),
    surface: look === "color" ? "secondary" : look === "split" ? pick(["secondary", "secondary", "subtle"]) : "surface",
    mark: "none", eyebrow: cut(page.meta.eyebrow ?? ai?.eyebrow ?? (page.title !== siteName ? siteName : ""), 40), title: cutEm(page.meta.headline ?? heroTitle(page, ai?.highlight), 80), body: cutEm(oneLine(page.meta.description ?? (para ? emphOf(para.md) : body)), 200),
    primary: cut(linkLines[0]?.text ?? (firstAnchor ? "둘러보기" : ""), 24), secondary: cut(linkLines[1]?.text ?? "", 24), slides: 1, nav: "none", card: false, ticker: false } as typeof hero;
  const links: Record<string, string> = {};
  // Without a link of its own, the hero's one filled 포인트 button leads into the page.
  if (!linkLines[0] && firstAnchor) links.primary = `#${firstAnchor}`;
  if (linkLines[0]) { const t = linkTarget(linkLines[0].href, ctx); if (t) links.primary = t; }
  if (linkLines[1]) { const t = linkTarget(linkLines[1].href, ctx); if (t) links.secondary = t; }
  const nodes: LayoutNode[] = [];
  // The hero's own emphasis besides the title: a notice card for a callout, else keywords running
  // along its foot (the page's sections), so the band says more than its title.
  const ticker = keywords.length >= 4 && !callout && look !== "split" ? keywords.join(", ").slice(0, 160).replace(/,[^,]*$/, "") : "";
  const extra: Partial<typeof config> = callout ? { card: true, texts: { cardTitle: cut(oneLine(callout.title || callout.icon || "공지"), 60), cardText: cut(oneLine(callout.text), 120), cardDate: "" } }
    : ticker && pick([true, true, false]) ? { ticker: true, texts: { ticker } } : {};
  const heroConfig = { ...config, ...extra };
  nodes.push({ ...newLayoutNode("hero"), name: "첫 화면", hero: heroConfig, src: { id: `${pid(page.ref)}:hero` }, ...(Object.keys(links).length ? { links } : {}) });
  // Intro text beyond the first paragraph is kept as a short prose section after the hero.
  const used = new Set<DocBlock>([para, callout].filter(Boolean) as DocBlock[]);
  // A table of contents (a list of in-page links only) is left out: the site has its own menu.
  const tocList = (b: DocBlock) => b.type === "list" && b.items.length >= 3 && b.items.every(i => /^\[[^\]]+\]\(#[^)]*\)$/.test(i.md.trim()));
  const rest = intro.filter(b => !used.has(b) && b.type !== "image" && !tocList(b) && !(b.type === "paragraph" && b.links.length && b.links.length === linkLines.length && b.links.every(l => b.text.includes(l.text)) && b.text.length <= 80));
  if (rest.length && plainOf(rest).length > 40) nodes.push({ ...blockNode("prose", { title: "", eyebrow: "", desc: "", more: "", md: sectionMarkdown(rest, ctx) }, "article"), name: "소개 글", src: { id: `${pid(page.ref)}:intro` } });
  return { nodes };
}

export type SiteNav = { label: string; path: string; ref: string; depth: number }[];

function docPageNode(page: DocPage, ctx: BuildCtx, nav: SiteNav, kind: PageKind): LayoutNode {
  const at = nav.findIndex(n => n.ref === page.ref);
  const siblings = nav;
  const metaOf = (re: RegExp) => Object.entries(page.meta).find(([k]) => re.test(k))?.[1] ?? "";
  const meta = [metaOf(/^(date|날짜|일자|작성일|게시일|created|published)/).slice(0, 10).replace(/-/g, "."), metaOf(/^(tags?|태그|분류|카테고리|category)/)].filter(Boolean).join(" · ");
  const detail = kind === "detail";
  const node = blockNode("docpage", { eyebrow: page.meta.category ?? "", title: cutEm(page.titleEm ?? page.title, 120), desc: page.meta.description ?? page.meta.summary ?? "", meta: detail ? meta : "", cover: img(ctx, page.cover), md: sectionMarkdown(page.blocks, ctx),
    nav: detail ? [] : siblings.map(n => ({ label: n.label, depth: String(Math.min(2, n.depth)) })), current: Math.max(0, at), prev: at > 0 ? siblings[at - 1].label : "", next: at >= 0 && at < siblings.length - 1 ? siblings[at + 1].label : "",
    sidebar: !detail && siblings.length > 1, toc: !detail && (page.blocks.filter(b => b.type === "heading").length >= 3), coverWide: !!page.cover }, detail ? "article" : "guide");
  const links: Record<string, string> = {};
  if (!detail) siblings.forEach((n, i) => { links[`nav:${i}`] = n.path; });
  if (at > 0) links.prev = siblings[at - 1].path;
  if (at >= 0 && at < siblings.length - 1) links.next = siblings[at + 1].path;
  return { ...node, name: "문서 페이지", src: { id: `${pid(page.ref)}:doc` }, ...(Object.keys(links).length ? { links } : {}) };
}

function headerNode(siteName: string, items: { label: string; href: string; children: { label: string; href: string }[] }[], menu: "overlay" | "expand", logo: string, cta?: { label: string; href: string }): LayoutNode {
  const base = withHeaderDefaults(defaultHeader(menu), menu);
  const menuItems: HeaderMenuItem[] = items.slice(0, 8).map(it => ({ label: cut(it.label, 40), children: it.children.slice(0, 12).map(c => ({ label: cut(c.label, 40), desc: "", icon: "", badge: "", image: "", items: [] })) }));
  const links: Record<string, string> = {};
  items.slice(0, 8).forEach((it, i) => { links[`menu:${i}`] = it.href; it.children.slice(0, 12).forEach((c, j) => { links[`menu:${i}:${j}`] = c.href; }); });
  links.logo = "/";
  if (cta) links.cta = cta.href;
  return { ...newLayoutNode("header"), name: "상단 메뉴", header: { ...base, logo: logo ? "slot" : "wordmark", logoImage: logo, logoText: cut(siteName, 40), items: menuItems, cta: cut(cta?.label ?? "", 24), submenu: menuItems.some(m => m.children.length) ? base.submenu : base.submenu, scroll: "sticky", mobileScroll: "sticky" }, links, src: { id: "site:header" } };
}

function footerNode(siteName: string, footerPage: DocPage | undefined, ctx: BuildCtx | null): LayoutNode {
  const base = withFooterDefaults(undefined);
  const text = footerPage ? plainOf(footerPage.blocks) : "";
  const year = new Date().getFullYear();
  const legal = footerPage ? footerPage.blocks.flatMap(b => b.type === "paragraph" ? b.links : b.type === "list" ? b.items.flatMap(i => linksFromMd(i.md)) : []).slice(0, 8) : [];
  const links: Record<string, string> = {};
  legal.forEach((l, i) => { const t = ctx ? linkTarget(l.href, ctx) : l.href; if (t) links[`legal:${i}`] = t; });
  return { ...newLayoutNode("footer"), name: "하단 정보", footer: { ...base, layout: "columns", lead: "none", logoText: cut(siteName, 40), info: cut(text.split("\n").filter(l => !legal.some(x => l.includes(x.text))).join("\n"), 400), legal: legal.map(l => cut(l.text, 30)), copyright: cut(`© ${year} ${siteName}`, 80), sitemap: true, sns: false, familySite: false, backToTop: true }, src: { id: "site:footer" }, ...(Object.keys(links).length ? { links } : {}) };
}

// The image resolver turns `bundle:` paths into the data URLs the caller prepared; others pass through.
const defaultImages = (map?: Map<string, string>) => (src: string) => src.startsWith(BUNDLE_IMAGE) ? map?.get(src.slice(BUNDLE_IMAGE.length)) ?? "" : src;
export const imageResolver = defaultImages;

export function buildSite(source: DocSource, opts: BuildOptions = {}): SiteDocument {
  const menu = opts.menu ?? "overlay";
  const images = opts.images ?? (src => src.startsWith(BUNDLE_IMAGE) ? "" : src);
  const root = source.pages[source.root];
  const siteName = root?.meta["site"] ?? root?.title ?? source.label;
  const hidden = (p: DocPage) => /^(true|yes|1)$/i.test(p.meta.hidden ?? p.meta.draft ?? "") || /^_(footer|header)/i.test(p.title) || /^_(footer|header)/i.test(p.ref.split("/").pop() ?? "");
  const footerPage = Object.values(source.pages).find(p => /^_?footer$/i.test(p.title) || /(^|\/)_footer\.(md|markdown)$/i.test(p.ref));

  // Paths: slug chain from the root, Korean kept.
  const paths = new Map<string, string>([[source.root, "/"]]);
  const taken = new Map<string, Set<string>>();
  const order: { ref: string; parent: string | null; depth: number }[] = [{ ref: source.root, parent: null, depth: 0 }];
  const walk = (ref: string, depth: number) => {
    const page = source.pages[ref];
    for (const child of page?.children ?? []) {
      const c = source.pages[child]; if (!c || paths.has(child) || hidden(c)) continue;
      const parentPath = paths.get(ref)!;
      const set = taken.get(parentPath) ?? new Set<string>(); taken.set(parentPath, set);
      const slug = uniqueSlug(c.meta.slug ?? c.title, set, "page");
      paths.set(child, pagePath(`${parentPath === "/" ? "" : parentPath}/${slug}`));
      order.push({ ref: child, parent: ref, depth: depth + 1 });
      walk(child, depth + 1);
    }
  };
  walk(source.root, 0);
  const href = (ref: string) => paths.get(ref) ?? paths.get(ref.replace(/-/g, "")) ?? "/";

  // Navigation: top-level pages (and their children as submenus), unless a page opts out.
  const topLevel = order.filter(o => o.depth === 1);
  const inNav = (ref: string) => !/^(false|no|0)$/i.test(source.pages[ref].meta.nav ?? "") && pageKindOf(source.pages[ref], source) !== "detail";
  const navItems = topLevel.filter(o => inNav(o.ref)).map(o => ({ label: source.pages[o.ref].meta.nav && !/^(true|yes)$/i.test(source.pages[o.ref].meta.nav) ? source.pages[o.ref].meta.nav : source.pages[o.ref].title,
    href: href(o.ref), children: order.filter(c => c.parent === o.ref && inNav(c.ref)).map(c => ({ label: source.pages[c.ref].title, href: href(c.ref) })) }));
  // Doc pages share a sidebar listing every doc-like page under the same top-level section.
  const navFor = (ref: string): SiteNav => {
    let top = ref; while (order.find(o => o.ref === top)?.parent && order.find(o => o.ref === top)!.parent !== source.root) top = order.find(o => o.ref === top)!.parent!;
    const subtree = (r: string, depth: number): SiteNav => [{ label: source.pages[r].title, path: href(r), ref: r, depth }, ...order.filter(o => o.parent === r && pageKindOf(source.pages[o.ref], source) !== "detail").flatMap(o => subtree(o.ref, depth + 1))];
    return top === source.root ? [{ label: root.title, path: "/", ref: source.root, depth: 0 }] : subtree(top, 0);
  };

  const ctxFor = (page: DocPage, position: number, total: number): BuildCtx => ({ page, source, href, position, total, images, seed: opts.seed });
  const pageIds = new Map(order.map(o => [o.ref, newPageId()]));
  const pages: SitePage[] = [];
  let oneSiteMenu: { label: string; href: string; children: never[] }[] | null = null;

  for (const { ref, parent } of order) {
    const page = source.pages[ref];
    const kind = pageKindOf(page, source);
    const nodes: LayoutNode[] = [];
    if (kind === "landing" || kind === "list") {
      const { intro, sections } = cutPage(page);
      const keywords = sections.map(sec => oneLine(sec.title)).filter(t => t && t.length <= 28);
      if (kind === "landing") {
        const heroNodes = heroOf(page, intro, ctxFor(page, -1, sections.length), opts, siteName, sections[0]?.anchor, keywords).nodes;
        nodes.push(...heroNodes);
        // Right under the hero, when it runs no ticker: the page's topics as a running 베이스 band.
        const hero = heroNodes.find(nd => nd.kind === "hero")?.hero;
        if (keywords.length >= 5 && !hero?.ticker && pickFor(`${ref}:band`, opts.seed, [true, false])) nodes.push({ ...blockNode("marquee", { eyebrow: "", title: "", items: keywords.slice(0, 12).map(text => ({ text, image: "" })) }, "band"), name: "키워드 띠", src: { id: `${pid(ref)}:band` } });
      }
      else nodes.push({ ...blockNode("subhero", { title: page.title, desc: page.meta.description ?? oneLine((intro.find(b => b.type === "paragraph") as BlockOf<"paragraph"> | undefined)?.text ?? ""), path: navFor(ref).map(n => n.label).slice(0, 3).join(" > "), crumbs: true, showTabs: false, tabs: [{ label: page.title }], bg: page.cover ? "image" : "color", image: img(ctxFor(page, 0, 0), page.cover), align: "center", height: 300 }, page.cover ? "image" : "color"), name: "페이지 제목", src: { id: `${pid(ref)}:title` } });
      // A list page with no H2 still shows its database or child pages.
      const parts = sections.length ? sections : intro.some(b => b.type === "database" || b.type === "page") ? [{ sid: sectionSid(ref, 0, ""), index: 0, title: "", titleEm: "", eyebrow: "", desc: "", blocks: intro.filter(b => b.type === "database" || b.type === "page"), items: [], anchor: "list" }] : [];
      let bodyIndex = 0;
      for (const section of parts) {
        const ctx = { ...ctxFor(page, section.index, parts.length), landing: kind === "landing" };
        const k = pickKind(section, ctx, opts);
        let node = buildSection(section, k, ctx);
        if (opts.overrides?.[section.sid]) node = { ...node, src: { id: section.sid, kind: opts.overrides[section.sid] } };
        // Background rhythm: alternate plain and tinted, CTAs on the brand color, numbers dark.
        // Color rhythm (60-30-10): neutral bands alternate; one section near the middle of a longer
        // page sits on a 베이스 band; bands that bring their own color (CTA, marquee, event strip,
        // a dark preset) keep it.
        const own = ["cta", "marquee", "promo", "section"].includes(k) || node.block?.surface === "inverse" || node.block?.surface === "secondary";
        const baseBand = parts.length >= 4 && section.index === Math.floor(parts.length / 2) && ["cards", "steps", "reviews", "faq", "split", "stats", "quote", "tabs", "team"].includes(k);
        node = own ? node : baseBand ? paint(node, "secondary") : paint(node, SURFACES[bodyIndex++ % 2]);
        // Small 포인트 marks: a section without an eyebrow of its own is numbered (01, 02 …).
        node = numbered(node, String(section.index + 1).padStart(2, "0"));
        nodes.push(node);
      }
      // Closing band: a page that ends without a call to action gets one, on 베이스 with a 포인트
      // button to where the source lives (the repository) and, when there is one, the install section.
      if (kind === "landing" && ref === source.root && source.homepage && !nodes.some(nd => nd.kind === "cta")) {
        const install = parts.find(p => /install|설치|getting started|시작|quick ?start/i.test(p.title));
        nodes.push({ ...newLayoutNode("cta"), name: "가입 · 문의 유도", src: { id: `${pid(ref)}:closing` },
          cta: { ...withCtaDefaults(undefined), layout: "center", surface: "secondary", eyebrow: "", title: cut(siteName, 80), text: cut(oneLine(page.meta.description ?? (intro.find(b => b.type === "paragraph") as BlockOf<"paragraph"> | undefined)?.text ?? ""), 200), primary: "GitHub에서 보기", secondary: install ? cut(install.title, 24) : "", contacts: [], countdown: false, image: "" },
          links: { primary: source.homepage, ...(install ? { secondary: `#${install.anchor}` } : {}) } });
      }
      if (ref === source.root && !navItems.length) oneSiteMenu = parts.filter(p => p.title).slice(0, 7).map(p => ({ label: p.title, href: `#${p.anchor}`, children: [] }));
    } else {
      nodes.push(docPageNode(page, ctxFor(page, 0, 1), kind === "detail" ? [] : navFor(ref), kind));
    }
    pages.push({ id: pageIds.get(ref)!, path: href(ref), title: page.title, kind, parent: parent ? pageIds.get(parent) ?? null : null, nav: !!parent && inNav(ref), ref, layout: { version: 1, nodes, menu } });
  }

  // Shared chrome: the same header and footer on every page.
  const lastCta = source.pages[source.root] ? cutPage(source.pages[source.root]).sections.filter(s => kw(s.title, /문의|연락|contact|상담/)).at(-1) : undefined;
  const header = headerNode(siteName, oneSiteMenu ?? navItems, menu, img(ctxFor(root, 0, 0), root?.meta.logo ?? ""), lastCta && oneSiteMenu ? { label: cut(lastCta.title, 24), href: `#${lastCta.anchor}` } : undefined);
  const footer = footerNode(siteName, footerPage, footerPage ? ctxFor(footerPage, 0, 1) : null);
  for (const p of pages) p.layout = { ...p.layout, nodes: [{ ...header, id: `header-${crypto.randomUUID()}` }, ...p.layout.nodes, { ...footer, id: `footer-${crypto.randomUUID()}` }] };
  return { version: 1, name: siteName, pages, description: root ? cut(oneLine(root.meta.description ?? opts.copy?.[root.ref]?.summary ?? (root.blocks.find(b => b.type === "paragraph") as BlockOf<"paragraph"> | undefined)?.text ?? ""), 200) : "" };
}

// Rebuilds one section in another shape (the builder's "다른 모양" menu).
export function rebuildSection(source: DocSource, sid: string, kind: LayoutKind, opts: { images?: (src: string) => string; href?: (ref: string) => string } = {}): LayoutNode | null {
  for (const page of Object.values(source.pages)) {
    const { sections } = cutPage(page);
    const section = sections.find(s => s.sid === sid);
    if (!section) continue;
    const pathOf = opts.href ?? (() => { const paths = buildSite(source, { images: opts.images }).pages; return (ref: string) => paths.find(p => p.ref === ref)?.path ?? "/"; })();
    const ctx: BuildCtx = { page, source, href: pathOf, position: section.index, total: sections.length, images: opts.images ?? (s => s) };
    return { ...buildSection(section, kind, ctx), src: { id: sid, kind } };
  }
  return null;
}
export function sectionCandidates(source: DocSource, sid: string): Candidate[] {
  for (const page of Object.values(source.pages)) {
    const { sections } = cutPage(page);
    const section = sections.find(s => s.sid === sid);
    if (section) return candidatesFor(section, { position: section.index, total: sections.length });
  }
  return [];
}
