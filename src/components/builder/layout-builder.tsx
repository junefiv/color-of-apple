"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import Link from "next/link";
import { captureExport } from "@/lib/html-export";
import { appendToZip, dataUrlBytes } from "@/lib/zip-append";
import { useAuth } from "@/components/auth/auth-provider";
import { BookOpenText, Eye, Loader2, X, ArrowDown, ArrowUp, Check, ChevronDown, Bot, Code2, Columns2, Columns3, Dices, Grid2x2, LayoutTemplate, Rows2, Download, FileCode2, FileJson, Frame, Lock, GripVertical, Image as ImageIcon, LayoutGrid, Layers, Megaphone, MousePointerClick, PanelBottom, Menu, Monitor, Plus, Redo2, RotateCcw, Smartphone, Trash2, Undo2 } from "lucide-react";
import { HeaderFrame } from "./header-frame";
import { HeaderSettings } from "./header-settings";
import { HeroFrame } from "./hero-frame";
import { HeroSettings } from "./hero-settings";
import { PageSettings } from "./page-settings";
import { CardsFrame } from "./cards-frame";
import { CardsSettings } from "./cards-settings";
import { CtaFrame } from "./cta-frame";
import { CtaSettings } from "./cta-settings";
import { FloatingFrame, floatPos } from "./floating-frame";
import { FloatingSettings } from "./floating-settings";
import { FooterFrame } from "./footer-frame";
import { FooterSettings } from "./footer-settings";
import { withCardsDefaults } from "@/lib/cards-config";
import { withCtaDefaults } from "@/lib/cta-config";
import { withFloatingDefaults } from "@/lib/floating-config";
import { withFooterDefaults } from "@/lib/footer-config";
import type { EditFocus } from "./settings-focus";
import { PresetPopover, type Anchor } from "./preset-popover";
import { StartSheet } from "./start-sheet";
import { PresetThumb } from "./preset-thumb";
import { BlockFrame } from "./block-frames";
import { BlockSettings } from "./block-settings";
import { blockIcons } from "./block-registry";
import { ComponentLibrary, type LibraryItem } from "./component-library";
import { blockSpecs, isOverlayBlock, specOf } from "@/lib/blocks";
import { setImage, withBlockDefaults } from "@/lib/block-schema";
import { headerItems, type HeaderMobileMenu } from "@/lib/header-config";
import { withHeroDefaults } from "@/lib/hero-config";
import { headerOf, presetSets } from "@/lib/layout-presets";
import { applyBrand, autoRecipe, buildRecipe, plainNames, recipeByKey, suggestNext } from "@/lib/page-recipes";
import { readImageFile } from "@/lib/image-data";
import { surfaceColors, surfaceVars } from "@/lib/section-surface";
import { MarkdownView } from "./markdown-view";
import { unzipSync, zipSync } from "fflate";
import { DocImportSheet } from "./doc-import-sheet";
import { LinkEditor, ShapePicker, SitePanel } from "./site-panel";
import { loadSite, saveSite } from "@/lib/site-store";
import { addCrawledPages, addPage, adoptPages, migrateSite, movePage, relativeHref, removePage, sameAddress, shareChrome, singlePageSite, syncNavMenu, validSiteDocument, type SiteDocument, type SitePage } from "@/lib/site";
import { crawlImported, IMPORT_ERRORS, importNotion, importSite, importUrl, refine, siteFrom, type Imported } from "@/lib/doc/client";
import type { SiteCrawl } from "@/lib/doc/crawl";
import { notDocument } from "@/lib/doc/sources";
import { newOwnerCode, ownershipDone, type OwnerProof } from "@/lib/doc/ownership";
import { OwnershipSheet } from "./ownership-sheet";
import { buildSite, rebuildSection, sectionCandidates } from "@/lib/doc/build";
import { mergeSite } from "@/lib/doc/merge";
import { applyLayoutPreset, findLayoutNode, insertLayoutNode, isComponentKind, isContainerKind, isLayoutPreset, isPageOnly, layoutFlow, layoutPresets, newCell, parentOf, type LayoutPresetKey, kindNames, migrateLayoutDocument, paddedComponent, pageOf, type LayoutKind, type PageFrame, moveLayoutNode, newLayoutNode, removeLayoutNode, resolveLayout, updateLayoutNode, validLayoutDocument, type Insets, type LayoutDocument, type LayoutNode, type LayoutStyle } from "@/lib/page-layout";

const emptyDocument: LayoutDocument = { version: 1, nodes: [], menu: "overlay" };
// A new page starts with a header and nothing else.
const starterDocument = (): LayoutDocument => ({ ...emptyDocument, nodes: [newLayoutNode("header")] });
type Device = "desktop" | "mobile";
// Where a dragged layer would land: next to `target` (before/after), inside it, or at the page end.
// slot: hero | logo | promo | cta | footer | card:<i> | aside (the column's side panel, node "page").
type ImageSlot = { node: string; slot: string };
const imageMax = (slot: string) => slot.startsWith("img:") ? 1600 : slot === "logo" || slot === "footer" || slot === "aside" ? 600 : slot === "promo" || slot.startsWith("card:") ? 1200 : 1800;
// Writes a dropped image into whichever component setting owns the slot.
function withImage(n: LayoutNode, slot: string, src: string, menu: HeaderMobileMenu): LayoutNode {
  const spec = specOf(n.kind);
  if (spec && slot.startsWith("img:")) return { ...n, block: setImage(withBlockDefaults(spec, n.block), slot.slice(4), src) };
  if (slot === "hero") return { ...n, hero: { ...withHeroDefaults(n.hero), image: src } };
  if (slot === "cta") return { ...n, cta: { ...withCtaDefaults(n.cta), image: src } };
  if (slot === "footer") return { ...n, footer: { ...withFooterDefaults(n.footer), logoImage: src } };
  if (slot.startsWith("card:")) { const cards = withCardsDefaults(n.cards), i = Number(slot.slice(5)); return { ...n, cards: { ...cards, items: cards.items.map((item, j) => j === i ? { ...item, image: src } : item) } }; }
  if (n.kind !== "header") return n;
  return slot === "promo" ? { ...n, header: { ...headerOf(n, menu), promo: true, promoImage: src } } : { ...n, header: { ...headerOf(n, menu), logo: "slot", logoImage: src } };
}
// Settings part each image slot focuses after a drop.
const imagePart = (slot: string) => slot.startsWith("img:") ? slot.slice(4).replace(/:image$/, "").replace(/^(\w+:\d+):\w+$/, "$1") : slot === "hero" ? "media" : slot === "cta" ? "image" : slot === "footer" ? "brand" : slot === "aside" ? "aside-logo" : slot;
const isFileDrag = (e: DragEvent | globalThis.DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
// The image slot under the pointer: a hero visual or a header logo marked with data-image-drop.
function imageSlotAt(e: DragEvent): ImageSlot | null {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-image-drop]");
  if (el?.dataset.imageDrop === "aside") return { node: "page", slot: "aside" };
  const owner = el?.closest<HTMLElement>(".lb-layout-node");
  return el && owner?.dataset.id ? { node: owner.dataset.id, slot: el.dataset.imageDrop! } : null;
}
// Page-level components offered in the layer panel, in survey frequency order after header and hero.
// Plain words lead and the trade name follows, so the list reads without knowing the jargon.
const componentButtons: [LayoutKind, string, typeof Frame][] = [["header", "상단 메뉴 · 헤더", Menu], ["hero", "첫 화면 · 히어로", ImageIcon], ["cards", "카드", LayoutGrid], ["cta", "가입 · 문의 유도 · CTA", Megaphone], ["footer", "하단 정보 · 푸터", PanelBottom], ["floating", "떠 있는 버튼 · 플로팅", MousePointerClick]];
const kindIcons = { ...blockIcons, section: Layers, frame: Frame, header: Menu, hero: ImageIcon, cards: LayoutGrid, cta: Megaphone, footer: PanelBottom, floating: MousePointerClick } as Record<LayoutKind, typeof Frame>;
// Everything the component library offers: the six built first, then the schema-described blocks.
const layoutIcons: Record<LayoutPresetKey, typeof Frame> = { band: Rows2, two: Columns2, three: Columns3, grid: Grid2x2 };
const libraryItems: LibraryItem[] = [
  // Layouts split the page into cells; every other component can go at page level or into a cell.
  ...layoutPresets.map(p => ({ kind: `layout:${p.key}`, name: p.name, note: p.note, group: "레이아웃", icon: layoutIcons[p.key] })),
  ...componentButtons.map(([kind, name, icon]) => ({ kind, name, icon, group: "기본 구조", note: ({ header: "로고 · 메뉴 · 하위 메뉴", hero: "큰 사진과 한 줄 소개", cards: "카드 여러 장을 나란히 · 슬라이더", cta: "가입 · 문의 · 구매를 권하는 구역", footer: "연락처 · 회사 정보 · 사이트맵", floating: "퀵메뉴 · 맨 위로 · 탭바" } as Record<string, string>)[kind] })),
  ...blockSpecs.map(spec => ({ kind: spec.kind, name: spec.name, note: spec.note, group: spec.group, icon: blockIcons[spec.kind] })),
];
// Components painting their own full-width background read the container gutter as a CSS var.
const gutterKinds = new Set<LayoutKind>(["hero", "cards", "cta", "footer"]);
// Side panel width plus its gap to the column (page-frame.css), so floats can line up with the column.
const asideSpan = 340 + 88;
const pageBrand = (doc: LayoutDocument) => doc.nodes.find(n => n.kind === "header")?.header?.logoText || "Brand";
// An open style popover: for a new layer (insert button) or for an existing one (`node`).
type StylePicker = { kind: LayoutKind; anchor: Anchor; node?: string };
const anchorOf = (el: Element): Anchor => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
// Live size shown beside the handle while a layer is being resized in the preview.
type Resizing = { id: string; w: number; h: number; label?: string };
// x/y/xy resize the layer; mt/mb drag its top or bottom margin.
type HandleAxis = "x" | "y" | "xy" | "mt" | "mb";
// "side" docks a header to the left or right of the PC page as a sidebar.
type DropHint = { parent: string | null; before?: string; target?: string; edge: "before" | "after" | "inside" | "end" | "side"; side?: "left" | "right"; axis: "x" | "y" };
export function LayoutBuilder({ platform }: { platform: "web" | "app" }) {
  // Separate mounted editors keep web and app documents and histories independent.
  return <LayoutEditor key={platform} platform={platform} />;
}

function LayoutEditor({ platform }: { platform: "web" | "app" }) {
  const [doc, setDoc] = useState<LayoutDocument>(emptyDocument);
  const [selected, setSelected] = useState("");
  const [device, setDevice] = useState<Device>(platform === "app" ? "mobile" : "desktop");
  const [past, setPast] = useState<LayoutDocument[]>([]);
  const [future, setFuture] = useState<LayoutDocument[]>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("불러오는 중");
  const [headerPreview, setHeaderPreview] = useState(false);
  // While set, both devices render off screen so the HTML export can read their markup.
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const { user, profile } = useAuth();
  // Exports are a Pro feature; the server checks the plan again before generating anything.
  const pro = profile?.plan === "pro";
  // File actions report in a toast; the status line belongs to autosave and would overwrite them.
  const [notice, setNotice] = useState("");
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 4000); return () => window.clearTimeout(timer); }, [notice]);
  const exportStage = useRef<HTMLDivElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState<EditFocus>();
  const focusCount = useRef(0);
  const [hint, setHint] = useState<DropHint | null>(null);
  // A layer dragged off both device screens is removed on drop; `trash` shows that will happen.
  const [trash, setTrash] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [imageOver, setImageOver] = useState<ImageSlot | null>(null);
  const [resizing, setResizing] = useState<Resizing | null>(null);
  const [picker, setPicker] = useState<StylePicker | null>(null);
  const [library, setLibrary] = useState<Anchor | null>(null);
  // The start sheet opens by itself on a page that has nothing but its starter header.
  const [startOpen, setStartOpen] = useState(false);
  // Bumped by every recipe fill: the page under the previews is a new one, so they scroll back to its top.
  const [toTop, setToTop] = useState(0);
  // Pages that came straight from a recipe fill: "another one" is on offer while the page is one of
  // them, including after undo or redo brings such a page back.
  const [fills] = useState(() => new WeakMap<LayoutDocument, { key: string; surprise: boolean }>());
  // Web pages belong to a site (several pages sharing header, footer and palette); the editor shows
  // one page at a time. `siteRef` holds the latest copy of every page, `site` redraws the page list.
  const multi = platform === "web";
  const siteKey = `coa-site-v1-${platform}`;
  const [site, setSite] = useState<SiteDocument | null>(null);
  const siteRef = useRef<SiteDocument | null>(null);
  const [activeId, setActiveId] = useState("");
  const histories = useRef(new Map<string, { past: LayoutDocument[]; future: LayoutDocument[] }>());
  const [importOpen, setImportOpen] = useState<false | "create" | "sync">(false);
  const [syncing, setSyncing] = useState("");
  const [useAi, setUseAi] = useState(true);
  // The site as it was before an import, sync or page deletion, for the toast's undo.
  const [siteBackup, setSiteBackup] = useState<{ site: SiteDocument; active: string } | null>(null);
  const [exportDoc, setExportDoc] = useState<LayoutDocument | null>(null);
  // Full-window preview where links work: menus and buttons open their pages, anchors scroll.
  const [preview, setPreview] = useState<{ page: string; device: Device } | null>(null);
  // An open detail modal in the preview, and a short hint for buttons that lead nowhere yet.
  const [previewDetail, setPreviewDetail] = useState<string | null>(null);
  const [previewHint, setPreviewHint] = useState("");
  // A link that could not be brought in: the hint offers to open it in a new tab instead.
  const [previewFailed, setPreviewFailed] = useState("");
  const [migrating, setMigrating] = useState(false);
  // A site read from an address keeps reading its deeper pages in the background after it is shown.
  const crawlRef = useRef<SiteCrawl | null>(null);
  const [crawlInfo, setCrawlInfo] = useState<{ pages: number; queued: number } | null>(null);
  const activeRef = useRef("");
  // "내 글인지 확인하기": open with a reason when an export asked for it.
  const [ownerOpen, setOwnerOpen] = useState<{ reason: string } | null>(null);
  useEffect(() => { activeRef.current = activeId; }, [activeId]);
  useEffect(() => () => { crawlRef.current?.stop(); }, []);
  useEffect(() => { if (!previewHint || migrating) return; const t = window.setTimeout(() => { setPreviewHint(""); setPreviewFailed(""); }, previewFailed ? 8000 : 3600); return () => window.clearTimeout(t); }, [previewHint, migrating, previewFailed]);
  const activePage = site?.pages.find(p => p.id === activeId);
  const pageFrame = pageOf(doc);
  // A mobile-first column shows the phone layout on the PC screen too, so edits there target mobile.
  const column = platform === "web" && pageFrame.mode === "column";
  // Image files decode asynchronously, so their commit reads the document as it is by then.
  const latest = useRef(doc);
  useEffect(() => { latest.current = doc; }, [doc]);
  const drag = useRef<{ id?: string; kind?: LayoutNode["kind"]; layout?: LayoutPresetKey } | null>(null);
  const node = findLayoutNode(doc.nodes, selected);
  const style = node ? resolveLayout(node, device === "mobile") : null;
  const storageKey = `coa-layout-v1-${platform}`;
  useEffect(() => {
    // Each platform keeps its own page; one never saved, unreadable or empty starts from the header-only page.
    let saved: LayoutDocument | null = null;
    try { const raw = localStorage.getItem(storageKey); const parsed: unknown = raw ? JSON.parse(raw) : null; if (validLayoutDocument(parsed)) saved = migrateLayoutDocument(parsed); } catch { /* Keep the editor usable without storage. */ }
    // An empty saved page (left from before pages started with a header) starts fresh too.
    const loaded = saved?.nodes.length ? saved : starterDocument();
    if (!multi) { setDoc(loaded); setStartOpen(loaded.nodes.length <= 1); setReady(true); return; }
    let cancelled = false;
    void loadSite(siteKey).then(stored => {
      if (cancelled) return;
      // A browser that only has the older single page gets it as the site's first page.
      const next = validSiteDocument(stored) ? migrateSite(stored) : singlePageSite(loaded);
      const home = next.pages.find(p => p.path === "/") ?? next.pages[0];
      siteRef.current = next; setSite(next); setActiveId(home.id); setDoc(home.layout);
      setStartOpen(next.pages.length === 1 && home.layout.nodes.length <= 1);
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [storageKey, siteKey, multi]);
  useEffect(() => {
    if (!ready) return;
    if (multi && siteRef.current) {
      // Header and footer edits reach every page; the site is written a moment after the last edit.
      const updated = shareChrome({ ...siteRef.current, pages: siteRef.current.pages.map(p => p.id === activeId ? { ...p, layout: doc } : p) }, activeId);
      siteRef.current = updated;
      const timer = window.setTimeout(() => { saveSite(siteKey, updated).then(() => setStatus("이 브라우저에 저장됨"), () => setStatus("저장 불가 · JSON으로 보관하세요")); }, 300);
      return () => window.clearTimeout(timer);
    }
    try { localStorage.setItem(storageKey, JSON.stringify(doc)); setStatus("이 브라우저에 저장됨"); } catch { setStatus("저장 불가 · JSON으로 보관하세요"); }
  }, [doc, ready, storageKey, multi, activeId, siteKey]);
  useEffect(() => { if (selected && !findLayoutNode(doc.nodes, selected)) setSelected(""); }, [doc.nodes, selected]);
  useEffect(() => {
    // A drag cancelled with Escape or dropped outside the artboards still has to clear the line.
    const clear = () => { setHint(null); setTrash(null); setImageOver(null); };
    // A file dropped beside an image slot must not make the browser navigate to it.
    const guard = (e: globalThis.DragEvent) => { if (isFileDrag(e)) e.preventDefault(); };
    const end = (e: globalThis.DragEvent) => { guard(e); clear(); };
    window.addEventListener("dragend", clear); window.addEventListener("drop", end); window.addEventListener("dragover", guard);
    return () => { window.removeEventListener("dragend", clear); window.removeEventListener("drop", end); window.removeEventListener("dragover", guard); };
  }, []);

  function storeSite(next: SiteDocument) { siteRef.current = next; setSite(next); void saveSite(siteKey, next).catch(() => setStatus("저장 불가 · JSON으로 보관하세요")); }
  function openPage(id: string, from = siteRef.current) {
    const page = from?.pages.find(p => p.id === id);
    if (!page) return;
    histories.current.set(activeId, { past, future });
    const h = id === activeId ? { past, future } : histories.current.get(id) ?? { past: [], future: [] };
    setActiveId(id); setDoc(page.layout); setPast(h.past); setFuture(h.future); setSelected(""); setToTop(c => c + 1);
  }
  // Replaces the whole site (an import, a sync, an undo of either), landing on `active` or the home page.
  function replaceSite(next: SiteDocument, note: string, backup: boolean, active?: string) {
    if (backup && siteRef.current) setSiteBackup({ site: siteRef.current, active: activeId });
    histories.current.clear();
    storeSite(next);
    const page = next.pages.find(p => p.id === active) ?? next.pages.find(p => p.path === "/") ?? next.pages[0];
    setActiveId(page.id); setDoc(page.layout); setPast([]); setFuture([]); setSelected(""); setStartOpen(false); setImportOpen(false); setToTop(c => c + 1);
    setNotice(note);
  }
  function undoSite() { if (!siteBackup) return; const { site: prev, active } = siteBackup; setSiteBackup(null); replaceSite(prev, "되돌렸어요", false, active); }
  function updatePage(id: string, patch: Partial<Pick<SitePage, "title" | "path" | "nav">>) {
    const current = siteRef.current; if (!current) return;
    let next = { ...current, pages: current.pages.map(p => p.id === id ? { ...p, ...(patch.title !== undefined ? { title: patch.title } : {}), ...(patch.nav !== undefined ? { nav: patch.nav } : {}) } : p) };
    if (patch.path !== undefined) next = movePage(next, id, patch.path);
    if (patch.nav !== undefined || patch.title !== undefined) next = syncNavMenu(next, id);
    storeSite(next);
    // Moving a page rewrites links on the open page too.
    const open = next.pages.find(p => p.id === activeId);
    if (open && open.layout !== current.pages.find(p => p.id === activeId)?.layout) setDoc(open.layout);
  }
  function newPage(parent: string | null) {
    if (!siteRef.current) return;
    const { site: next, page } = addPage(siteRef.current, parent, doc);
    storeSite(next); openPage(page.id, next);
    setNotice(`‘${page.title}’ 페이지를 만들었어요 · 왼쪽에서 이름과 주소를 바꿀 수 있어요`);
  }
  function deletePage(id: string) {
    const current = siteRef.current; if (!current) return;
    const gone = current.pages.find(p => p.id === id);
    // Its menu item goes with it.
    const next = removePage(syncNavMenu({ ...current, pages: current.pages.map(p => p.id === id ? { ...p, nav: false } : p) }, id), id);
    if (next === current || !gone) return;
    setSiteBackup({ site: current, active: activeId });
    storeSite(next);
    if (!next.pages.some(p => p.id === activeId)) openPage((next.pages.find(p => p.path === "/") ?? next.pages[0]).id, next);
    setNotice(`‘${gone.title}’ 페이지를 삭제했어요`);
  }
  // Sections the person redrew in another shape keep that shape through a sync.
  const overridesOf = (s: SiteDocument) => Object.fromEntries(s.pages.flatMap(p => p.layout.nodes.filter(n => n.src?.kind).map(n => [n.src!.id, n.src!.kind!])));
  async function finishSync(imported: Imported, ai: boolean) {
    const current = siteRef.current; if (!current) return;
    let options: Parameters<typeof siteFrom>[1] = { overrides: overridesOf(current) }, aiNote = "";
    if (ai && user) {
      setSyncing("AI로 다듬는 중…");
      const refined = await refine(imported.source, await user.getIdToken().catch(() => null));
      options = { ...options, ...refined.options };
      aiNote = refined.ai === "used" ? " · AI로 다듬었어요" : "";
    }
    const next = siteFrom(imported, options);
    // The same original stays checked through a sync.
    const keep = current.source?.owner && next.source && current.source.url === next.source.url ? { ...next.source, owner: current.source.owner } : next.source;
    const merged: SiteDocument = { ...mergeSite(current, next), source: keep, description: next.description || current.description };
    replaceSite(merged, `문서와 동기화했어요 · 내용만 바꾸고 디자인은 그대로예요${aiNote}`, true, activeId);
  }
  async function sync() {
    const source = siteRef.current?.source; if (!source) return;
    if (source.kind === "zip" || source.kind === "markdown" || !source.url) { setImportOpen("sync"); return; }
    setSyncing("문서 읽는 중…");
    try { await finishSync(source.kind === "notion" ? await importNotion(source.url, source.token ?? "") : source.kind === "url" ? await readWholeSite(source.url) : await importUrl(source.url), useAi); }
    catch (e) { setNotice(IMPORT_ERRORS[e instanceof Error ? e.message : ""] ?? "동기화하지 못했어요 · 잠시 후 다시 시도해 주세요"); }
    finally { setSyncing(""); }
  }
  // A sync reads the site again to the end (the crawl's limits), then merges it as one document.
  async function readWholeSite(url: string): Promise<Imported> {
    const progress = (pages: number) => setSyncing(`페이지 ${pages}개 읽는 중…`);
    const { imported, crawl } = await importSite(url, p => progress(p.pages));
    if (!crawl) return imported;
    const off = crawl.subscribe(p => progress(p.pages));
    try { await crawl.done; } finally { off(); }
    return crawlImported(crawl);
  }
  // Background pages are folded in every few seconds; pages already there are left as they are.
  function mergeCrawl(crawl: SiteCrawl) {
    const current = siteRef.current;
    if (!current || current.source?.url !== crawl.start) return 0;
    const built = siteFrom(crawlImported(crawl), { overrides: overridesOf(current) });
    const { site: next, added } = addCrawledPages(current, built);
    if (!added.length) return 0;
    // Redrawing ("다른 배치 보기") works from the whole document read so far.
    storeSite(current.source && built.source ? { ...next, source: { ...current.source, snapshot: built.source.snapshot } } : next);
    // The open page's links to the new pages now point inside; its layout is swapped only if they did.
    const open = next.pages.find(p => p.id === activeRef.current);
    if (open && JSON.stringify(open.layout) !== JSON.stringify(latest.current)) setDoc(open.layout);
    return added.length;
  }
  function attachCrawl(crawl?: SiteCrawl) {
    if (crawlRef.current && crawlRef.current !== crawl) crawlRef.current.stop();
    crawlRef.current = crawl ?? null;
    if (!crawl || crawl.phase === "done" || crawl.phase === "stopped") { setCrawlInfo(null); return; }
    let timer = 0, merged = crawl.size;
    const flush = () => { timer = 0; mergeCrawl(crawl); merged = crawl.size; };
    setCrawlInfo({ pages: crawl.size, queued: crawl.queued });
    const off = crawl.subscribe(p => {
      if (crawlRef.current !== crawl) { off(); return; }
      if (p.phase === "done" || p.phase === "stopped") {
        if (timer) window.clearTimeout(timer);
        const before = siteRef.current?.pages.length ?? 0;
        flush(); off(); setCrawlInfo(null);
        const total = siteRef.current?.pages.length ?? before;
        setNotice(p.error === "rate_limited" ? `페이지 ${total}개까지 만들었어요 · 너무 빨리 읽어 잠시 멈췄어요. ‘동기화’로 이어서 읽을 수 있어요` : p.phase === "stopped" ? `페이지 ${total}개에서 멈췄어요` : `나머지 페이지까지 다 만들었어요 · 모두 ${total}개`);
        return;
      }
      setCrawlInfo({ pages: p.pages, queued: p.queued });
      if (!timer && crawl.size > merged) timer = window.setTimeout(flush, 2500);
    });
  }
  // "다른 배치 보기" for a document site: every document page drawn again with a new seed (other
  // presets, hero, color rhythm). Shapes the person picked, hand-made layers and pages, and the
  // shared header and footer stay. One toast undo brings the previous look back.
  function reroll() {
    const current = siteRef.current, snapshot = current?.source?.snapshot;
    if (!current || !snapshot) return;
    const next = buildSite(snapshot, { overrides: overridesOf(current), seed: Math.floor(Math.random() * 1e9) });
    replaceSite({ ...mergeSite(current, { ...next, name: current.name }, true), source: current.source, description: current.description }, "다른 배치로 바꿨어요 · 문서 내용과 고른 모양은 그대로예요", true, activeId);
  }
  // Redraws an imported section in another of its candidate shapes, keeping its background.
  function reshape(kind: LayoutKind) {
    const current = siteRef.current, snapshot = current?.source?.snapshot;
    if (!node?.src || !snapshot || !current) return;
    const rebuilt = rebuildSection(snapshot, node.src.id, kind, { href: ref => current.pages.find(p => p.ref === ref)?.path ?? "/" });
    if (!rebuilt) return;
    const surface = node.block?.surface ?? node.cards?.surface;
    const painted = surface && rebuilt.block && typeof rebuilt.block.surface === "string" ? { ...rebuilt, block: { ...rebuilt.block, surface } } : surface && rebuilt.cards ? { ...rebuilt, cards: { ...rebuilt.cards, surface: surface as never } } : rebuilt;
    patchNode(() => ({ ...painted, id: node.id }));
    setNotice(`‘${kindNames[kind]}’ 모양으로 바꿨어요 · 문서를 다시 동기화해도 이 모양이 유지돼요`);
  }
  const previewPage = preview ? site?.pages.find(p => p.id === preview.page) : undefined;
  const previewDoc = preview ? (preview.page === activeId || !site ? doc : siteRef.current?.pages.find(p => p.id === preview.page)?.layout ?? doc) : doc;
  const previewStage = useRef<HTMLDivElement>(null);
  const [previewScroll, setPreviewScroll] = useState<{ hash: string; at: number } | null>(null);
  function openPreview() { setPreview({ page: activeId, device: platform === "app" ? "mobile" : device }); setPreviewScroll(null); }
  // The link a click in the preview means: a Markdown link, a menu item, or a part the layer links.
  function linkAt(target: HTMLElement): string | undefined {
    const md = target.closest<HTMLElement>("[data-href]")?.dataset.href;
    if (md) return md;
    const nodeEl = target.closest<HTMLElement>("[data-id]");
    const node = nodeEl && findLayoutNode(previewDoc.nodes, nodeEl.dataset.id ?? "");
    if (!node?.links || !nodeEl) return undefined;
    const li = target.closest(".hd-nav > li, .hd-snav > li");
    if (li?.parentElement) return node.links[`menu:${Array.from(li.parentElement.children).indexOf(li)}`];
    for (let el: HTMLElement | null = target; el && el !== nodeEl; el = el.parentElement) {
      const key = el.dataset.edit;
      if (key && node.links[key]) return node.links[key];
      if (el.parentElement?.dataset.edit === "buttons") { const i = Array.from(el.parentElement.children).indexOf(el); const k = i === 0 ? "primary" : "secondary"; if (node.links[k]) return node.links[k]; }
    }
    return undefined;
  }
  // An outside link clicked in the preview: the page it points at is read (a GitHub repository or
  // file, a Markdown address, or a web page turned into Markdown), built in this site's style and
  // added as pages; links to that address across the site now open the new page. Video, map and
  // social links still open in a new tab.
  async function openOutside(href: string) {
    const current = siteRef.current;
    const goTo = (pageId: string, note: string) => { setPreview(v => v && { ...v, page: pageId }); setPreviewScroll({ hash: "", at: Date.now() }); setPreviewHint(note); };
    if (!current || !multi) { window.open(href, "_blank", "noopener,noreferrer"); return; }
    const source = current.source;
    if ((source?.url && sameAddress(source.url, href)) || (source?.snapshot?.homepage && sameAddress(source.snapshot.homepage, href))) {
      const home = current.pages.find(p => p.path === "/"); if (home) goTo(home.id, "이 사이트의 원문 주소예요 · 첫 페이지로 왔어요"); return;
    }
    const known = current.pages.find(p => p.origin && sameAddress(p.origin, href));
    if (known) { goTo(known.id, ""); return; }
    // Video, social, map, file and shop links are not documents: they open in a new tab.
    let host = "";
    try { host = new URL(href).hostname; } catch { host = ""; }
    if (!host || notDocument(host)) { window.open(href, "_blank", "noopener,noreferrer"); return; }
    if (migrating) return;
    const crawl = crawlRef.current;
    let inside = false;
    try { inside = !!crawl && crawl.start === source?.url && crawl.inScope(new URL(href)); } catch { inside = false; }
    if (crawl && inside) {
      setMigrating(true); setPreviewFailed(""); setPreviewHint("이 페이지를 먼저 만드는 중이에요…");
      try {
        const read = await crawl.want(href);
        if (read) mergeCrawl(crawl);
        const target = read && siteRef.current?.pages.find(p => p.origin && (sameAddress(p.origin, href) || sameAddress(p.origin, read.url)));
        if (target) { goTo(target.id, ""); return; }
      } finally { setMigrating(false); }
    }
    setMigrating(true); setPreviewFailed(""); setPreviewHint("링크한 페이지를 읽어서 이 사이트의 페이지로 옮기는 중이에요…");
    try {
      // A Notion page is read as a page published to the web; anything else as its address says.
      const built = siteFrom(/^https?:\/\/([\w-]+\.)*(notion\.so|notion\.site)\//i.test(href) ? await importNotion(href, "") : await importUrl(href));
      const latest = siteRef.current ?? current;
      const { site: next, page } = adoptPages(latest, built, href, doc);
      setSiteBackup({ site: latest, active: activeId });
      storeSite(next);
      // Links on the open page that pointed outside now point at the new page.
      const open = next.pages.find(p => p.id === activeId);
      if (open) setDoc(open.layout);
      goTo(page.id, `‘${page.title}’ 페이지를 가져왔어요 · 이제 이 링크는 사이트 안에서 열려요`);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setPreviewFailed(href);
      setPreviewHint(IMPORT_ERRORS[code] ? `가져오지 못했어요 · ${IMPORT_ERRORS[code]}` : "이 링크의 페이지를 가져오지 못했어요 (사이트가 막았거나 로그인이 필요해요)");
    } finally { setMigrating(false); }
  }
  // The detail a click in the preview opens: Markdown kept on the clicked part of its layer.
  function detailAt(target: HTMLElement): string | undefined {
    const nodeEl = target.closest<HTMLElement>("[data-id]");
    const node = nodeEl && findLayoutNode(previewDoc.nodes, nodeEl.dataset.id ?? "");
    if (!node?.details || !nodeEl) return undefined;
    for (let el: HTMLElement | null = target; el && el !== nodeEl; el = el.parentElement) {
      const key = el.dataset.edit;
      if (key && node.details[key]) return node.details[key];
    }
    return undefined;
  }
  function followPreviewLink(e: React.MouseEvent) {
    const target = e.target as HTMLElement;
    const detail = detailAt(target);
    if (detail) { e.preventDefault(); e.stopPropagation(); setPreviewDetail(detail); return; }
    const href = linkAt(target);
    if (!href) {
      // A button with nothing behind it says so instead of silently doing nothing.
      if (target.closest(".hr-btn, .ct-btn, .bk-btn, .bk-link, .hd-cta, .dk-callout-cta, .sc-more, [data-edit^=card]")) { e.preventDefault(); e.stopPropagation(); setPreviewHint("이 버튼에는 아직 연결된 곳이 없어요 · 편집 화면에서 버튼을 누르고 ‘링크’로 연결할 수 있어요"); }
      return; // Tabs, accordions and sliders keep working.
    }
    e.preventDefault(); e.stopPropagation();
    if (/^https?:/.test(href)) { void openOutside(href); return; }
    if (/^(mailto:|tel:)/.test(href)) { window.open(href, "_blank", "noopener,noreferrer"); return; }
    const [path, hash = ""] = href.split("#");
    const page = path ? site?.pages.find(p => p.path === path) : previewPage;
    if (path && !page) { setNotice(`‘${path}’ 페이지가 사이트에 없어요`); return; }
    if (page && page.id !== preview?.page) setPreview(v => v && { ...v, page: page.id });
    setPreviewScroll({ hash, at: Date.now() });
  }
  useEffect(() => {
    if (!previewScroll) return;
    const timer = window.setTimeout(() => {
      const stage = previewStage.current; if (!stage) return;
      const view = stage.querySelector<HTMLElement>(".lb-viewport");
      const id = decodeURIComponent(previewScroll.hash);
      const el = id ? stage.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"], [id="${CSS.escape(id)}"]`) : null;
      if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); else if (view) view.scrollTop = 0;
    }, 80);
    return () => window.clearTimeout(timer);
  }, [previewScroll, preview?.page]);
  useEffect(() => {
    if (!preview) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { if (previewDetail) setPreviewDetail(null); else setPreview(null); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [preview, previewDetail]);
  function commit(next: LayoutDocument) { setPast(p => [...p.slice(-49), doc]); setFuture([]); setDoc(next); }
  function patchNode(update: (n: LayoutNode) => LayoutNode) { if (node) commit({ ...doc, nodes: updateLayoutNode(doc.nodes, node.id, update) }); }
  function patchStyle(patch: Partial<LayoutStyle>) { patchNode(n => ({ ...n, [device]: { ...n[device], ...patch } })); }
  function add(kind: LayoutNode["kind"], parent: string | null = null, before?: string, prepare: (n: LayoutNode) => LayoutNode = n => n) {
    const item = prepare(newLayoutNode(kind));
    const siblings = parent ? findLayoutNode(doc.nodes, parent)?.children ?? [] : doc.nodes;
    const index = before ? siblings.findIndex(n => n.id === before) : siblings.length;
    commit({ ...doc, nodes: insertLayoutNode(doc.nodes, item, parent, index < 0 ? undefined : index) }); setSelected(item.id);
  }
  function beginDrag(e: DragEvent, payload: NonNullable<typeof drag.current>) { e.stopPropagation(); drag.current = payload; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", JSON.stringify(payload)); }
  function drop(e: DragEvent, parent: string | null, before?: string) {
    e.preventDefault(); e.stopPropagation(); const source = drag.current; drag.current = null; if (!source) return;
    if (source.id) commit({ ...doc, nodes: moveLayoutNode(doc.nodes, source.id, parent, before) });
    else if (source.kind) add(source.kind, isPageOnly(source.kind) ? null : parent, before, source.layout ? n => applyLayoutPreset(n, source.layout!) : undefined);
  }
  // Layouts, headers, footers and floating layers live at page level; everything else can also go into a cell.
  // Near a layer's edge (or anywhere on a component) the drop goes beside it, otherwise inside it.
  function hintAt(e: DragEvent, mobile: boolean): DropHint | null {
    const source = drag.current; if (!source) return null;
    const moving = source.id ? findLayoutNode(doc.nodes, source.id) : undefined;
    const kind = source.kind ?? moving?.kind;
    const pageLevel = !!kind && isPageOnly(kind);
    if (kind === "header" && !mobile) {
      const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width;
      if (x < .1 || x > .9) return { parent: null, edge: "side", side: x < .1 ? "left" : "right", axis: "x" };
    }
    let el = (e.target as HTMLElement).closest<HTMLElement>(".lb-layout-node");
    while (pageLevel && el?.dataset.parent) el = el.parentElement?.closest<HTMLElement>(".lb-layout-node") ?? null;
    if (!el) return { parent: null, edge: "end", axis: "y" };
    const id = el.dataset.id!, parent = el.dataset.parent || null;
    if (moving && (moving.id === id || findLayoutNode(moving.children, id))) return null;
    const target = findLayoutNode(doc.nodes, id); if (!target) return null;
    const axis = parent && resolveLayout(findLayoutNode(doc.nodes, parent)!, mobile).direction === "row" ? "x" : "y";
    const rect = el.getBoundingClientRect();
    const size = axis === "y" ? rect.height : rect.width;
    const pos = ((axis === "y" ? e.clientY - rect.top : e.clientX - rect.left) / size) || 0;
    const container = !pageLevel && isContainerKind(target.kind);
    const edge = container ? Math.min(.25, 16 / size) : .5;
    if (container && pos > edge && pos < 1 - edge) return { parent: id, target: id, edge: "inside", axis };
    if (pos <= .5) return { parent, before: id, target: id, edge: "before", axis };
    const siblings = parent ? findLayoutNode(doc.nodes, parent)!.children : doc.nodes;
    return { parent, before: siblings[siblings.findIndex(n => n.id === id) + 1]?.id, target: id, edge: "after", axis };
  }
  function trackHint(e: DragEvent, mobile: boolean) {
    e.preventDefault(); e.stopPropagation(); setTrash(null);
    if (!drag.current && isFileDrag(e)) {
      const slot = imageSlotAt(e);
      e.dataTransfer.dropEffect = slot ? "copy" : "none";
      setImageOver(prev => prev?.node === slot?.node && prev?.slot === slot?.slot ? prev : slot);
      return;
    }
    const next = hintAt(e, mobile);
    e.dataTransfer.dropEffect = next ? "move" : "none";
    setHint(prev => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
  }
  async function placeImage(e: DragEvent) {
    e.preventDefault(); e.stopPropagation(); setImageOver(null);
    const slot = imageSlotAt(e), file = e.dataTransfer.files[0];
    if (!slot || !file) return;
    let src: string;
    try { src = await readImageFile(file, imageMax(slot.slot)); } catch { setStatus("이미지를 읽지 못했어요"); return; }
    const current = latest.current;
    const next = slot.node === "page" ? { ...current, page: { ...pageOf(current), asideImage: src } } : { ...current, nodes: updateLayoutNode(current.nodes, slot.node, n => withImage(n, slot.slot, src, current.menu)) };
    setPast(p => [...p.slice(-49), current]); setFuture([]); setDoc(next);
    setSelected(slot.node === "page" ? "" : slot.node); setFocus({ node: slot.node, part: imagePart(slot.slot), at: ++focusCount.current });
  }
  // Docks a dragged or new header beside the PC page; it moves first so the phone keeps it on top.
  function placeSide(e: DragEvent, side: "left" | "right") {
    e.preventDefault(); e.stopPropagation(); const source = drag.current; drag.current = null; if (!source) return;
    const item = source.id ? findLayoutNode(doc.nodes, source.id) : source.kind === "header" ? newLayoutNode("header") : undefined;
    if (item?.kind !== "header") return;
    const rest = source.id ? removeLayoutNode(doc.nodes, item.id) : doc.nodes;
    commit({ ...doc, nodes: [{ ...item, header: { ...headerOf(item, doc.menu), placement: side } }, ...rest] }); setSelected(item.id);
  }
  function dropAtHint(e: DragEvent, mobile: boolean) {
    if (!drag.current && isFileDrag(e)) { void placeImage(e); return; }
    const target = hint ?? hintAt(e, mobile); setHint(null);
    if (!target) { e.preventDefault(); drag.current = null; return; }
    if (target.edge === "side") { placeSide(e, target.side!); return; }
    // Dragging a sidebar back into the page flow turns it into a top header again.
    const moving = drag.current?.id ? findLayoutNode(doc.nodes, drag.current.id) : undefined;
    if (!mobile && moving?.kind === "header" && headerOf(moving, doc.menu).placement !== "top") {
      e.preventDefault(); e.stopPropagation(); drag.current = null;
      const nodes = updateLayoutNode(moveLayoutNode(doc.nodes, moving.id, target.parent, target.before), moving.id, n => ({ ...n, header: { ...headerOf(n, doc.menu), placement: "top" } }));
      commit({ ...doc, nodes }); return;
    }
    drop(e, target.parent, target.before);
  }
  function selectFrom(id: string, part: string | undefined, mobile: boolean) {
    setSelected(id); setDevice(mobile ? "mobile" : "desktop");
    setFocus(part ? { node: id, part, at: ++focusCount.current } : undefined);
  }
  function reorder(offset: number) {
    if (!node) return;
    function siblings(nodes: LayoutNode[], parent: string | null): { nodes: LayoutNode[]; parent: string | null } | undefined {
      if (nodes.some(n => n.id === selected)) return { nodes, parent };
      for (const n of nodes) { const found = siblings(n.children, n.id); if (found) return found; }
    }
    const group = siblings(doc.nodes, null); if (!group) return;
    const index = group.nodes.findIndex(n => n.id === selected); const target = index + offset;
    if (target < 0 || target >= group.nodes.length) return;
    commit({ ...doc, nodes: moveLayoutNode(doc.nodes, selected, group.parent, offset < 0 ? group.nodes[target].id : group.nodes[target + 1]?.id) });
  }
  function download(name: string, body: string, type: string) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  }
  function exportLayout() { download(`color-of-apple-${platform}-layout.json`, JSON.stringify(doc, null, 2), "application/json"); }
  async function importLayout(file: File | undefined) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validLayoutDocument(parsed)) { setNotice("불러오지 못했어요 · 이 빌더에서 내보낸 구조 JSON인지 확인해 주세요"); return; }
      commit(migrateLayoutDocument(parsed)); setSelected(""); setNotice(`‘${file.name}’ 구조를 불러왔어요`);
    } catch { setNotice("파일을 읽지 못했어요 · JSON 파일인지 확인해 주세요"); }
  }
  // Every page in turn: render it off screen, capture it, have the server build its HTML, then put
  // each page's folder at its path in one archive (relative links make it open from disk too).
  // Exports (and later deploys) wait until the person shows the original is theirs.
  function ownerGate(): boolean {
    const source = siteRef.current?.source;
    if (!multi || ownershipDone(source)) return true;
    openOwner("이 사이트는 다른 곳의 글로 만들었어요.");
    return false;
  }
  function openOwner(reason: string) {
    const current = siteRef.current, source = current?.source;
    if (!current || !source) return;
    // A site made before codes existed gets one now.
    if (!source.owner) storeSite({ ...current, source: { ...source, owner: { code: newOwnerCode() } } });
    setOwnerOpen({ reason });
  }
  function markOwned(proof: OwnerProof) {
    const current = siteRef.current;
    if (!current?.source) return;
    storeSite({ ...current, source: { ...current.source, owner: proof } });
    setOwnerOpen(null);
    setNotice("내 글로 확인했어요 · 이제 내보낼 수 있어요");
  }
  async function exportSite() {
    if (!ownerGate()) return;
    const current = siteRef.current;
    if (!current || !user) { setNotice("로그인한 Pro 계정에서 내보낼 수 있어요"); return; }
    const files: Record<string, Uint8Array> = {};
    const slug = (current.name || "site").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "site";
    try {
      for (const [i, page] of current.pages.entries()) {
        setNotice(`사이트를 내보내는 중이에요 · ${i + 1}/${current.pages.length} ‘${page.title}’`);
        setExportDoc(page.layout); setExporting("site");
        await new Promise(resolve => window.setTimeout(resolve, 160));
        const stage = exportStage.current;
        const captured = stage ? captureExport({ stage, platform, doc: page.layout, title: page.title ? `${page.title} · ${current.name}` : current.name, resolve: href => relativeHref(page.path, href) }) : null;
        if (!captured) throw new Error("capture");
        const body = JSON.stringify({ ...captured, format: "html", images: captured.images.map(src => src.slice(5, src.indexOf(";"))) });
        if (body.length > 4_300_000) throw new Error("too_large");
        const response = await fetch("/api/builder/export", { method: "POST", headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" }, body });
        if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "export_failed");
        let zip: Uint8Array = new Uint8Array(await response.arrayBuffer());
        const paths = response.headers.get("x-export-images")?.split(",").filter(Boolean) ?? [];
        if (paths.length) zip = appendToZip(zip, paths.flatMap((path, k) => captured.images[k] ? [{ path, data: dataUrlBytes(captured.images[k]) }] : []));
        const prefix = page.path === "/" ? "" : `${page.path.slice(1)}/`;
        for (const [name, data] of Object.entries(unzipSync(zip))) {
          const rest = name.slice(name.indexOf("/") + 1);
          if (!rest || (prefix && rest === "README.md")) continue;
          files[`${slug}/${prefix}${rest}`] = data;
        }
      }
      const url = URL.createObjectURL(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a"); a.href = url; a.download = `${slug}-site.zip`; a.click(); URL.revokeObjectURL(url);
      setNotice(`사이트 ZIP을 내려받았어요 · 페이지 ${current.pages.length}개`);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setNotice(code === "pro_required" ? "코드 내보내기는 Pro 전용이에요" : code === "too_large" ? "페이지가 너무 커서 내보낼 수 없어요 · 이미지를 줄여 주세요" : "사이트를 내보내지 못했어요 · 잠시 후 다시 시도해 주세요");
    } finally { setExporting(null); setExportDoc(null); }
  }
  async function requestExport(format: ExportKind, captured: NonNullable<ReturnType<typeof captureExport>>) {
    if (!user) { setNotice("로그인한 Pro 계정에서 내보낼 수 있어요"); return; }
    // Images stay here: the server gets only their types and says where each one goes in the ZIP.
    const body = JSON.stringify({ ...captured, format, images: captured.images.map(src => src.slice(5, src.indexOf(";"))) });
    if (body.length > 4_300_000) { setNotice("페이지가 너무 커서 내보낼 수 없어요 · 레이어 수를 줄여 주세요"); return; }
    setNotice("코드를 만드는 중이에요…");
    try {
      const response = await fetch("/api/builder/export", { method: "POST", headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" }, body });
      if (!response.ok) {
        const code = ((await response.json().catch(() => ({}))) as { error?: string }).error;
        setNotice(code === "pro_required" ? "코드 내보내기는 Pro 전용이에요" : code === "sign_in_required" ? "로그인이 필요해요 · 이메일 인증을 마친 계정으로 로그인해 주세요" : response.status === 413 ? "페이지가 너무 커서 내보낼 수 없어요 · 레이어 수를 줄여 주세요" : "내보내지 못했어요 · 잠시 후 다시 시도해 주세요");
        return;
      }
      const name = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `color-of-apple-${platform}.${format === "markdown" ? "md" : "zip"}`;
      let file: Blob = await response.blob();
      const paths = response.headers.get("x-export-images")?.split(",").filter(Boolean) ?? [];
      if (format !== "markdown" && paths.length) {
        const images = paths.flatMap((path, i) => captured.images[i] ? [{ path, data: dataUrlBytes(captured.images[i]) }] : []);
        file = new Blob([appendToZip(new Uint8Array(await file.arrayBuffer()), images) as BlobPart], { type: "application/zip" });
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
      setNotice(format === "markdown" ? "AI용 브리프를 내려받았어요" : "코드 ZIP을 내려받았어요");
    } catch { setNotice("내보내지 못했어요 · 연결을 확인해 주세요"); }
  }
  useEffect(() => {
    if (!exporting || exporting === "site") return;
    const format = exporting;
    // The off-screen artboards are in the DOM by now; a short timer lets their own effects settle.
    // (A timer, not animation frames: those pause in background tabs and would leave the export stuck.)
    const timer = window.setTimeout(() => {
      const stage = exportStage.current;
      const path = activePage?.path ?? "/";
      const captured = stage ? captureExport({ stage, platform, doc, title: activePage?.title || site?.name || `${platform === "web" ? "웹" : "앱"} 페이지`, resolve: href => relativeHref(path, href) }) : null;
      setExporting(null);
      if (!captured) { setNotice("내보내지 못했어요 · 다시 시도해 주세요"); return; }
      void requestExport(format, captured);
    }, 60);
    return () => window.clearTimeout(timer);
  // The capture reads the document as it was when the export started.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exporting, platform]);
  function trackTrash(e: DragEvent) {
    const id = drag.current?.id;
    // Only existing layers can be thrown away, and only once the pointer has left the device frames.
    if (!id || (e.target as HTMLElement).closest(".lb-device-shell")) { if (trash) setTrash(null); return; }
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
    if (trash !== id) { setTrash(id); setHint(null); }
  }
  function dropInTrash(e: DragEvent) {
    const id = drag.current?.id; setTrash(null);
    if (!id || (e.target as HTMLElement).closest(".lb-device-shell")) return;
    e.preventDefault(); drag.current = null;
    const gone = findLayoutNode(doc.nodes, id); if (!gone) return;
    commit({ ...doc, nodes: removeLayoutNode(doc.nodes, id) }); setRemoved(gone.name);
  }
  useEffect(() => { if (!removed) return; const timer = window.setTimeout(() => setRemoved(null), 4000); return () => window.clearTimeout(timer); }, [removed]);
  // Where a new layer from the library goes: into the selected cell or layout, beside the selected
  // component, or (for page-level layers) after the selected layer's page-level ancestor.
  // Additions to the page end go above a footer that closes the page, so the footer stays last.
  function aboveFooter(kind: LayoutKind) {
    if (kind === "footer" || kind === "floating" || isOverlayBlock(kind)) return undefined;
    const last = doc.nodes.filter(n => n.kind !== "floating" && !isOverlayBlock(n.kind)).at(-1);
    return last?.kind === "footer" ? last.id : undefined;
  }
  function insertTarget(kind: LayoutKind): { parent: string | null; before?: string } {
    if (!node) return { parent: null, before: aboveFooter(kind) };
    const parent = parentOf(doc.nodes, node.id) ?? null;
    if (isPageOnly(kind)) {
      let top = node.id;
      for (let up = parent; up; up = parentOf(doc.nodes, up) ?? null) top = up;
      return { parent: null, before: doc.nodes[doc.nodes.findIndex(n => n.id === top) + 1]?.id };
    }
    if (isContainerKind(node.kind)) return { parent: node.id };
    const siblings = parent ? findLayoutNode(doc.nodes, parent)!.children : doc.nodes;
    return { parent, before: siblings[siblings.findIndex(n => n.id === node.id) + 1]?.id };
  }
  // Fills the page from a recipe, or auto-completes it (a freshly drawn structure and styles) when no
  // key is given. The page keeps its own header (restyled), and the whole fill is one undo step.
  function fill(key: string | null, vary: boolean, brand = "") {
    const recipe = key ? recipeByKey(key) : autoRecipe(platform);
    if (!recipe) return;
    const next = { ...doc, nodes: applyBrand(buildRecipe(recipe, { menu: doc.menu, header: doc.nodes.find(n => n.kind === "header"), vary }), brand, doc.menu) };
    fills.set(next, { key: recipe.key, surprise: !key });
    commit(next); setSelected(""); setStartOpen(false); setToTop(count => count + 1);
    setNotice(key ? `‘${recipe.name}’ 구성으로 채웠어요` : `구역 ${next.nodes.length}개로 자동 완성해 채웠어요`);
  }
  // Another take: a new structure after auto-complete, the same recipe in other styles otherwise.
  function another() { const from = fills.get(doc); if (from) fill(from.surprise ? null : from.key, true); }
  // One click adds a suggested section in its default style, above a footer that closes the page.
  function quickAdd(kind: LayoutKind) {
    const tabbar = platform === "app" && kind === "floating";
    add(kind, null, aboveFooter(kind), tabbar ? n => presetSets.floating!.apply(n, "tabbar", doc.menu) : undefined);
  }
  function pickStyle(key: string) {
    if (!picker) return;
    const set = presetSets[picker.kind]!;
    if (picker.node) { const id = picker.node; commit({ ...doc, nodes: updateLayoutNode(doc.nodes, id, n => set.apply(n, key, doc.menu)) }); setSelected(id); }
    else { const at = insertTarget(picker.kind); add(picker.kind, at.parent, at.before, n => key === "default" ? n : set.apply(n, key, doc.menu)); }
    setPicker(null);
  }
  function addLayout(key: LayoutPresetKey) { const at = insertTarget("section"); add("section", at.parent, at.before, n => applyLayoutPreset(n, key)); }
  // `target` picks where the library inserts: a cell or layout id, or "" for the page.
  function openLibrary(el: Element, target?: string) { if (target !== undefined) setSelected(target); setLibrary(anchorOf(el)); }
  function setPage(patch: Partial<PageFrame>) {
    commit({ ...doc, page: { ...pageFrame, ...patch } });
    // The PC artboard edits mobile values only while it shows a column, so follow the mode switch.
    if (patch.mode) setDevice(patch.mode === "column" ? "mobile" : "desktop");
  }
  // Dragging a handle updates the document live and records one undo step when released.
  // Width only applies to layers inside another layer; page-level width comes from the page frame.
  function beginResize(e: React.PointerEvent, id: string, axis: HandleAxis, box: DOMRect, scale: number, narrow: boolean) {
    e.preventDefault(); e.stopPropagation();
    const start = doc, key = narrow ? "mobile" : "desktop";
    const x0 = e.clientX, y0 = e.clientY, w0 = box.width / scale, h0 = box.height / scale;
    const snap = (v: number) => Math.round(v / 4) * 4;
    const startNode = findLayoutNode(doc.nodes, id);
    setSelected(id); setDevice(narrow ? "mobile" : "desktop");
    const move = (ev: PointerEvent) => {
      const dy = (ev.clientY - y0) / scale;
      const w = snap(Math.max(40, Math.min(1440, w0 + (ev.clientX - x0) / scale)));
      const h = snap(Math.max(24, Math.min(1440, h0 + dy)));
      if (axis === "mt" || axis === "mb") {
        // Margin handles sit outside the layer: dragging away from it grows that margin.
        if (!startNode) return;
        const m = [...resolveLayout(startNode, narrow).margin] as Insets, edge = axis === "mt" ? 0 : 2;
        m[edge] = Math.max(0, Math.min(1440, snap(m[edge] + (axis === "mt" ? -dy : dy))));
        setResizing({ id, w: Math.round(w0), h: m[edge], label: `${axis === "mt" ? "위" : "아래"} 마진 ${m[edge]}` });
        setDoc(d => ({ ...d, nodes: updateLayoutNode(d.nodes, id, n => ({ ...n, [key]: { ...n[key], margin: m } })) }));
        return;
      }
      // Headers, cards, CTAs and footers are as tall as their content plus the layer's padding, so
      // their bottom edge grows or shrinks the top and bottom padding evenly.
      if (startNode && axis === "y" && (startNode.kind === "header" || paddedComponent(startNode.kind))) {
        const [t, r, b, l] = resolveLayout(startNode, narrow).padding;
        const padding: Insets = [Math.max(0, Math.min(1440, snap(t + dy / 2))), r, Math.max(0, Math.min(1440, snap(b + dy / 2))), l];
        setResizing({ id, w: Math.round(w0), h, label: `패딩 ${padding[0]} · ${padding[2]}` });
        // A min-height left on the layer by older drags would hold it open, so padding takes over.
        setDoc(d => ({ ...d, nodes: updateLayoutNode(d.nodes, id, n => ({ ...n, [key]: { ...n[key], height: 0, padding } })) }));
        return;
      }
      setResizing({ id, w: axis === "y" ? Math.round(w0) : w, h: axis === "x" ? Math.round(h0) : h });
      setDoc(d => ({ ...d, nodes: updateLayoutNode(d.nodes, id, n => {
        // A hero's height is its own setting, so its bottom edge switches it to a custom px height.
        if (n.kind === "hero") { const hero = withHeroDefaults(n.hero); return { ...n, hero: narrow ? { ...hero, mobileHeight: "custom", mobileHeightPx: Math.max(160, h) } : { ...hero, height: "custom", heightPx: Math.max(160, h) } }; }
        const patch: Partial<LayoutStyle> = { ...(axis !== "y" ? { sizing: "fixed" as const, width: w } : {}), ...(axis !== "x" ? { height: h } : {}) };
        return { ...n, [key]: { ...n[key], ...patch } };
      }) }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move); setResizing(null);
      setPast(p => [...p.slice(-49), start]); setFuture([]);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up, { once: true });
  }
  function undo() { if (!past.length) return; setFuture(f => [doc, ...f]); setDoc(past[past.length - 1]); setPast(p => p.slice(0, -1)); }
  function redo() { if (!future.length) return; setPast(p => [...p, doc]); setDoc(future[0]); setFuture(f => f.slice(1)); }
  function removeSelected() { const gone = findLayoutNode(doc.nodes, selected); if (!gone) return; commit({ ...doc, nodes: removeLayoutNode(doc.nodes, selected) }); setRemoved(gone.name); }
  // Editor shortcuts stay out of the way while a field is being typed in.
  const shortcuts = useRef({ undo, redo, removeSelected });
  shortcuts.current = { undo, redo, removeSelected };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      // Key events can target the window or document, which have no closest(); treat those like the body.
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable=true], .lb-popover")) return;
      if (target && target !== document.body && !target.closest(".layout-builder")) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) shortcuts.current.redo(); else shortcuts.current.undo(); }
      else if (mod && k === "y") { e.preventDefault(); shortcuts.current.redo(); }
      else if (!mod && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); shortcuts.current.removeSelected(); }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const renderTree = (nodes: LayoutNode[], parent: string | null, depth = 0): React.ReactNode => nodes.map(n => <div key={n.id}>
    <button className={`lb-tree-node ${selected === n.id ? "active" : ""}`} style={{ paddingLeft: 10 + depth * 14 }} draggable onDragStart={e => beginDrag(e, { id: n.id })} onDragEnd={() => { drag.current = null; }} onDragOver={e => e.preventDefault()} onDrop={e => drop(e, parent, n.id)} onClick={() => setSelected(n.id)}><GripVertical size={11} /><span>{(() => { const Icon = kindIcons[n.kind]; return <Icon size={13} />; })()}</span>{n.name}{resolveLayout(n, device === "mobile").hidden ? <small>숨김</small> : isContainerKind(n.kind) && !n.children.length ? <small className="lb-tree-empty">비어 있음</small> : null}</button>
    {renderTree(n.children, n.id, depth + 1)}
  </div>);

  // Layouts and cells with nothing in them yet: the page is not finished while any remain.
  const emptyCells = (function collect(nodes: LayoutNode[]): LayoutNode[] { return nodes.flatMap(n => [...(isContainerKind(n.kind) && !n.children.length ? [n] : []), ...collect(n.children)]); })(doc.nodes);
  const suggestions = suggestNext(doc.nodes, platform);
  const pickerSet = picker && presetSets[picker.kind];
  // Each choice previews the layer it would produce: the existing layer restyled, or a new one.
  const pickerChoices = (() => {
    if (!picker || !pickerSet) return [];
    const base = (picker.node && findLayoutNode(doc.nodes, picker.node)) || newLayoutNode(picker.kind);
    const items = (() => { const header = doc.nodes.find(n => n.kind === "header"); return header ? headerOf(header, doc.menu).items : headerItems; })();
    const choice = (key: string, name: string, note: string, n: LayoutNode) => ({ key, name, note,
      thumb: <PresetThumb node={n} menu={doc.menu} items={items} />, preview: <PresetThumb node={n} menu={doc.menu} items={items} size="large" /> });
    const styled = pickerSet.presets.map(p => choice(p.key, p.name, p.note, pickerSet.apply(base, p.key, doc.menu)));
    return picker.node ? styled : [choice("default", "기본", "기본 설정 그대로", base), ...styled];
  })();
  // "다른 모양" for a section that came from the document, and link targets for the link editor.
  const snapshot = site?.source?.snapshot;
  const shapeChoices = node?.src && snapshot ? sectionCandidates(snapshot, node.src.id) : [];
  const linkTargets = [...(site?.pages ?? []).map(p => ({ value: p.path, label: `페이지 · ${p.title}` })), ...doc.nodes.filter(n => n.anchor).map(n => ({ value: `#${n.anchor}`, label: `이 페이지 구역 · ${n.name}` }))];
  return <div className="layout-builder" data-platform={platform}>
    {preview && <div className="lb-preview" role="dialog" aria-label="미리보기">
      <div className="lb-preview-bar">
        <Eye size={15} /><b>미리보기</b><small>메뉴 · 버튼 · 링크가 실제로 동작해요</small>{crawlInfo && <span className="lb-crawl-pill" role="status"><Loader2 size={12} className="dk-spin" />더 깊은 페이지 만드는 중 · {crawlInfo.pages}개</span>}
        {site && site.pages.length > 1 && <select aria-label="미리볼 페이지" value={preview.page} onChange={e => { setPreview({ ...preview, page: e.target.value }); setPreviewScroll({ hash: "", at: Date.now() }); }}>{site.pages.map(p => <option key={p.id} value={p.id}>{p.title} · {p.path}</option>)}</select>}
        {platform === "web" && <div className="lb-steps" role="group" aria-label="미리볼 화면"><button aria-pressed={preview.device === "desktop"} onClick={() => setPreview({ ...preview, device: "desktop" })}><Monitor size={14} />PC</button><button aria-pressed={preview.device === "mobile"} onClick={() => setPreview({ ...preview, device: "mobile" })}><Smartphone size={14} />모바일</button></div>}
        <button className="lb-preview-close" aria-label="미리보기 닫기" onClick={() => setPreview(null)}><X size={16} /></button>
      </div>
      {previewHint && <div className="lb-preview-hint" role="status">{migrating && <Loader2 size={13} className="dk-spin" />}{previewHint}{previewFailed && <button type="button" onClick={() => { window.open(previewFailed, "_blank", "noopener,noreferrer"); setPreviewFailed(""); setPreviewHint(""); }}>새 탭에서 열기</button>}</div>}
      {previewDetail && <div className="lb-preview-modal" role="dialog" aria-label="자세히" onClick={e => { if (e.target === e.currentTarget) setPreviewDetail(null); }}>
        <div className="coa-modal-card" style={surfaceVars("bk", "surface") as CSSProperties}><button type="button" className="coa-modal-close" aria-label="닫기" onClick={() => setPreviewDetail(null)}>×</button><MarkdownView md={previewDetail} /></div>
      </div>}
      <div className="lb-preview-stage" ref={previewStage} onClickCapture={followPreviewLink}>
        <DeviceArtboard key={`${preview.page}-${preview.device}`} mobile={preview.device === "mobile"} active={false} onActivate={NOOP} onClear={NOOP} onPage={NOOP} onStyle={NOOP} onResize={NOOP} resizing={null} doc={previewDoc} selected="" onSelect={NOOP} onDrag={NOOP} hint={null} onHint={NOOP} onDropHint={NOOP} onLeave={NOOP} removing={null} imageOver={null} headerPreview="" onAdd={NOOP} suggest={[]} onQuick={NOOP} toTop={0} />
      </div>
    </div>}
    {ownerOpen && site?.source?.owner && <OwnershipSheet source={site.source as NonNullable<SiteDocument["source"]> & { owner: OwnerProof }} reason={ownerOpen.reason} onVerified={markOwned} onClose={() => setOwnerOpen(null)} />}
    {importOpen && <DocImportSheet signedIn={!!user} getToken={async () => user ? user.getIdToken().catch(() => null) : null} replacing={(site?.pages.length ?? 0) > 1 || doc.nodes.length > 1}
      syncKind={importOpen === "sync" ? (site?.source?.kind === "markdown" ? "markdown" : "zip") : undefined} initialText={importOpen === "sync" ? site?.source?.text : undefined}
      onImported={importOpen === "sync" ? async (imported, ai) => { await finishSync(imported, ai); } : undefined}
      onDone={(next, note, crawl) => { replaceSite(next, note, true); attachCrawl(crawl); }} onClose={() => setImportOpen(false)} />}
    {library && <ComponentLibrary anchor={library} items={libraryItems} onClose={() => setLibrary(null)}
      onDrag={(e, kind) => { const layout = kind.slice(7); beginDrag(e, kind.startsWith("layout:") && isLayoutPreset(layout) ? { kind: "section", layout } : { kind: kind as LayoutKind }); setLibrary(null); }}
      onPick={kind => { const layout = kind.slice(7); if (kind.startsWith("layout:") && isLayoutPreset(layout)) addLayout(layout); else setPicker({ kind: kind as LayoutKind, anchor: library }); setLibrary(null); }} />}
    {picker && pickerSet && <PresetPopover title={`${pickerSet.title} 스타일`} note={picker.node ? "눌러서 크게 본 뒤 ‘이 스타일로 바꾸기’를 누르세요. 내가 쓴 문구와 이미지는 그대로 남아요." : "눌러서 크게 본 뒤 ‘이 스타일로 추가’를 누르세요. 두 번 누르면 바로 추가돼요."}
      anchor={picker.anchor} choices={pickerChoices} onPick={pickStyle} onClose={() => setPicker(null)} action={picker.node ? "이 스타일로 바꾸기" : "이 스타일로 추가"} />}
    <div className="lb-toolbar"><div className="lb-history"><button aria-label="배치 실행 취소" title="실행 취소 · Ctrl+Z" disabled={!past.length} onClick={undo}><Undo2 size={14} /></button><button aria-label="배치 다시 실행" title="다시 실행 · Ctrl+Shift+Z" disabled={!future.length} onClick={redo}><Redo2 size={14} /></button><span /><button className="lb-recipe-open" title="추천 구성으로 한 번에 채우기" aria-haspopup="dialog" onClick={() => setStartOpen(true)}><LayoutTemplate size={14} /><b>추천 구성</b></button>{multi && <button className="lb-recipe-open" title="노션 · 마크다운 문서를 사이트로" aria-haspopup="dialog" onClick={() => setImportOpen("create")}><BookOpenText size={14} /><b>문서로 만들기</b></button>}{multi && site?.source?.snapshot && <button className="lb-recipe-again" title="같은 문서를 다른 스타일 · 배경 리듬으로 다시 배치해요" onClick={reroll}><Dices size={14} /><b>다른 배치 보기</b></button>}{fills.has(doc) && <button className="lb-recipe-again" title="누를 때마다 다른 구성과 스타일로 다시 채워요" onClick={another}><Dices size={14} /><b>다른 안 보기</b></button>}</div><div className="lb-steps" role="group" aria-label="편집할 화면">{platform === "web" ? <><button aria-pressed={device === "desktop" && !column} disabled={column} title="PC 화면의 배치를 고쳐요" onClick={() => setDevice("desktop")}><Monitor size={14} />PC 편집</button><button aria-pressed={device === "mobile"} title="모바일에서만 달라지는 배치를 고쳐요" onClick={() => setDevice("mobile")}><Smartphone size={14} />모바일 편집</button></> : <span className="lb-app-label"><Smartphone size={14} />앱 화면 만들기 · 375 × 667</span>}</div><button className="lb-preview-open" title="크게 띄워 메뉴 · 버튼 · 링크를 눌러 보기 (Esc로 닫기)" onClick={openPreview} disabled={!doc.nodes.length}><Eye size={14} /><span>미리보기</span></button><details className="lb-file-menu"><summary className="lb-export"><Download size={14} /><span>내보내기</span><ChevronDown size={12} /></summary><div role="menu">
      {!pro && <div className="lb-file-pro"><Lock size={13} /><span><b>내보내기는 Pro에서 열려요</b><small>무료 플랜에서는 만들고 저장까지 할 수 있어요.</small></span><Link href="/pricing">요금제 보기</Link></div>}
      {multi && (site?.pages.length ?? 0) > 1 && <button role="menuitem" disabled={!pro || !!exporting} onClick={e => { (e.currentTarget.closest("details") as HTMLDetailsElement).open = false; void exportSite(); }}><FileCode2 size={14} /><span><b>사이트 전체 HTML{!pro && <i className="lb-pro-tag">Pro</i>}</b><small>페이지 {site?.pages.length}개 · 주소마다 폴더와 index.html</small></span></button>}
      {EXPORTS.map(item => <button key={item.format} role="menuitem" disabled={!pro || !!exporting || !doc.nodes.length} onClick={e => { (e.currentTarget.closest("details") as HTMLDetailsElement).open = false; if (ownerGate()) setExporting(item.format); }}><item.icon size={14} /><span><b>{item.name}{!pro && <i className="lb-pro-tag">Pro</i>}</b><small>{item.note}</small></span></button>)}
      <button role="menuitem" disabled={!pro} onClick={e => { (e.currentTarget.closest("details") as HTMLDetailsElement).open = false; exportLayout(); }}><FileJson size={14} /><span><b>구조 JSON{!pro && <i className="lb-pro-tag">Pro</i>}</b><small>백업하거나 다른 브라우저로 옮길 때</small></span></button>
      <button role="menuitem" onClick={e => { (e.currentTarget.closest("details") as HTMLDetailsElement).open = false; importInput.current?.click(); }}><Download size={14} style={{ transform: "rotate(180deg)" }} /><span><b>구조 불러오기</b><small>내보낸 JSON으로 이어서 작업</small></span></button>
    </div></details><input ref={importInput} type="file" accept="application/json,.json" hidden onChange={e => { void importLayout(e.target.files?.[0]); e.target.value = ""; }} /></div>
    <div className="lb-body"><aside className="lb-controls" aria-label="레이어와 배치 속성">{multi && site && <SitePanel site={site} active={activeId} syncing={syncing} ai={useAi} onAi={setUseAi} signedIn={!!user} onSelect={id => openPage(id)} onAdd={newPage} onUpdate={updatePage} onDelete={deletePage} onSync={() => void sync()} onImport={() => setImportOpen("create")} onUndo={siteBackup ? undoSite : undefined} onOwner={() => openOwner("")} />}{multi && crawlInfo && <div className="lb-crawl" role="status"><Loader2 size={13} className="dk-spin" /><span><b>더 깊은 페이지를 만드는 중</b><small>{crawlInfo.pages}개 읽음 · {crawlInfo.queued}개 남음 · 다 되면 메뉴와 링크에 이어 붙여요</small></span><button type="button" onClick={() => crawlRef.current?.stop()}>그만</button></div>}<div className="lb-control-heading"><Layers size={14} /><strong>레이어{multi && activePage && (site?.pages.length ?? 0) > 1 ? ` · ${activePage.title}` : ""}</strong><small>드래그로 이동</small></div><div className="lb-tree" onDragOver={e => e.preventDefault()} onDrop={e => drop(e, null)}>{platform === "web" && <button className={`lb-tree-node lb-tree-page ${selected ? "" : "active"}`} onClick={() => setSelected("")}><Monitor size={12} />페이지<small>{pageFrame.mode === "full" ? "화면 가득" : pageFrame.mode === "contained" ? `컨테이너 ${pageFrame.maxWidth}` : `컬럼 ${pageFrame.maxWidth}`}</small></button>}{doc.nodes.length ? renderTree(doc.nodes, null) : <p>아직 레이어가 없어요.<br />구역을 추가해 시작하세요.</p>}<button type="button" className="lb-root-drop" title="끌어온 레이어를 여기 놓으면 페이지 맨 끝으로 가요" onClick={e => openLibrary(e.currentTarget, node && isContainerKind(node.kind) ? node.id : "")}><Plus size={12} />{node && isContainerKind(node.kind) ? `선택한 ${node.kind === "frame" ? "칸" : "레이아웃"} 안에 추가` : "구역 추가"}</button></div>
      {node && style ? <div className="lb-properties"><div className="lb-control-heading"><strong>배치 속성</strong><span className="lb-device-tag">{device === "desktop" ? "PC" : "모바일"}</span></div><label className="lb-field">이름<input value={node.name} onChange={e => patchNode(n => ({ ...n, name: e.target.value }))} /></label><div className="lb-device-notice">{column ? "모바일 퍼스트 컬럼이에요.\nPC 화면도 모바일 배치를 그대로 씁니다." : device === "desktop" ? "PC의 기본 배치를 편집합니다." : "미지정 값은 PC에서 이어받습니다.\n변경한 속성만 모바일에 적용됩니다."}</div>
        {/* What goes into a layout or cell comes first: it is why the layer was selected. */}
        {isContainerKind(node.kind) && <div className="lb-container-actions"><button onClick={e => openLibrary(e.currentTarget, node.id)}><Plus size={12} />이 안에 구역 추가</button><button onClick={() => add("frame", node.id, undefined, () => newCell())}><Frame size={12} />칸 추가</button></div>}
        {pageFrame.mode === "contained" && platform === "web" && doc.nodes.includes(node) && <label className="lb-check"><input type="checkbox" checked={!!node.bleed} onChange={e => patchNode(n => ({ ...n, bleed: e.target.checked }))} />컨테이너 무시 · 내용도 화면 끝까지</label>}
        {/* A component draws its own inner layout, so only its own settings lead; spacing and size fold away below. */}
        {isComponentKind(node.kind) ? <>
        {node.kind === "header" && <HeaderSettings config={headerOf(node, doc.menu)} onChange={header => patchNode(n => ({ ...n, header }))} preview={headerPreview} onPreview={setHeaderPreview} focus={focus?.node === node.id ? focus : undefined} />}
        {node.kind === "hero" && <HeroSettings config={withHeroDefaults(node.hero)} onChange={hero => patchNode(n => ({ ...n, hero }))} focus={focus?.node === node.id ? focus : undefined} />}
        {node.kind === "cards" && <CardsSettings config={withCardsDefaults(node.cards)} onChange={cards => patchNode(n => ({ ...n, cards }))} focus={focus?.node === node.id ? focus : undefined} />}
        {node.kind === "cta" && <CtaSettings config={withCtaDefaults(node.cta)} onChange={cta => patchNode(n => ({ ...n, cta }))} focus={focus?.node === node.id ? focus : undefined} />}
        {node.kind === "footer" && <FooterSettings config={withFooterDefaults(node.footer)} onChange={footer => patchNode(n => ({ ...n, footer }))} focus={focus?.node === node.id ? focus : undefined} />}
        {specOf(node.kind) && <BlockSettings key={node.id} spec={specOf(node.kind)!} config={withBlockDefaults(specOf(node.kind)!, node.block)} onChange={block => patchNode(n => ({ ...n, block }))} focus={focus?.node === node.id ? focus : undefined} />}
        {node.kind === "floating" && <FloatingSettings config={withFloatingDefaults(node.floating)} onChange={floating => patchNode(n => ({ ...n, floating }))} focus={focus?.node === node.id ? focus : undefined} />}
        {shapeChoices.length > 1 && <ShapePicker node={node} candidates={shapeChoices} onPick={reshape} />}
        {multi && <LinkEditor key={`links-${node.id}`} node={node} focusPart={focus?.node === node.id ? focus.part : undefined} targets={linkTargets} onChange={links => patchNode(n => { const next = { ...n, links }; if (!links) delete next.links; return next; })} />}
        <details className="lb-advanced"><summary>여백 · 크기</summary>
        <InsetsEditor label="Padding · 안쪽 여백" value={style.padding} onChange={padding => patchStyle({ padding })} />
        <InsetsEditor label="Margin · 바깥 여백" value={style.margin} onChange={margin => patchStyle({ margin })} />
        <Numeric label="최소 높이" value={style.height} onChange={height => patchStyle({ height })} />
        <label className="lb-check"><input type="checkbox" checked={!!style.screen} onChange={e => patchStyle({ screen: e.target.checked })} />화면 높이 가득 · 첫 화면을 꽉 채워요</label>
        </details>
        {device === "mobile" && <><label className="lb-check"><input type="checkbox" checked={style.hidden} onChange={e => patchStyle({ hidden: e.target.checked })} />모바일에서 이 레이어 숨기기</label><button className="lb-reset" onClick={() => patchNode(n => ({ ...n, mobile: {} }))}><RotateCcw size={12} />모바일 조정 초기화</button></>}
        </> : <>
        <label className="lb-field">배치 방향{style.swipe && <small className="lb-field-note">밀어 넘기기를 켜면 가로 한 줄로 고정돼요</small>}<select value={style.swipe ? "row" : style.direction} disabled={style.swipe} onChange={e => patchStyle({ direction: e.target.value as LayoutStyle["direction"] })}><option value="column">세로 · Column</option><option value="row">가로 · Row</option><option value="grid">그리드 · Grid</option></select></label>
        {style.direction === "grid" && !style.swipe && <Numeric label="열 개수" value={style.columns} min={1} max={12} onChange={columns => patchStyle({ columns })} />}
        <div className="lb-two-fields"><label className="lb-field">교차축 정렬<select value={style.align} onChange={e => patchStyle({ align: e.target.value as LayoutStyle["align"] })}><option value="stretch">채우기</option><option value="start">시작</option><option value="center">가운데</option><option value="end">끝</option></select></label><label className="lb-field">주축 정렬<select value={style.justify} onChange={e => patchStyle({ justify: e.target.value as LayoutStyle["justify"] })}><option value="start">시작</option><option value="center">가운데</option><option value="end">끝</option><option value="space-between">양쪽 분배</option></select></label></div>
        <div className="lb-flow-flags"><label className="lb-check"><input type="checkbox" checked={!!style.swipe} onChange={e => patchStyle({ swipe: e.target.checked })} />가로로 밀어 넘기기 · 카드 줄을 스와이프로</label><label className="lb-check"><input type="checkbox" checked={!!style.reverse} onChange={e => patchStyle({ reverse: e.target.checked })} />순서 뒤집기 · 이미지와 글 자리 바꾸기</label><label className="lb-check"><input type="checkbox" checked={!!style.screen} onChange={e => patchStyle({ screen: e.target.checked })} />화면 높이 가득 · 첫 화면을 꽉 채워요</label></div>
        <Numeric label="요소 사이 간격" value={style.gap} onChange={gap => patchStyle({ gap })} />
        <InsetsEditor label="Padding · 안쪽 여백" value={style.padding} onChange={padding => patchStyle({ padding })} />
        <InsetsEditor label="Margin · 바깥 여백" value={style.margin} onChange={margin => patchStyle({ margin })} />
        <div className="lb-two-fields"><label className="lb-field">너비<select value={style.sizing} onChange={e => patchStyle({ sizing: e.target.value as LayoutStyle["sizing"] })}><option value="fill">부모 채우기</option><option value="fixed">고정 px</option></select></label><Numeric label="최소 높이" value={style.height} onChange={height => patchStyle({ height })} /></div>
        {style.sizing === "fixed" && <Numeric label="고정 너비" value={style.width} onChange={width => patchStyle({ width })} />}
        {device === "mobile" && <><label className="lb-check"><input type="checkbox" checked={style.hidden} onChange={e => patchStyle({ hidden: e.target.checked })} />모바일에서 이 레이어 숨기기</label><button className="lb-reset" onClick={() => patchNode(n => ({ ...n, mobile: {} }))}><RotateCcw size={12} />모바일 조정 초기화</button></>}
        </>}
                <div className="lb-node-actions"><button aria-label="선택 레이어 위로" onClick={() => reorder(-1)}><ArrowUp size={13} /></button><button aria-label="선택 레이어 아래로" onClick={() => reorder(1)}><ArrowDown size={13} /></button><button onClick={removeSelected} title="Delete 키로도 지울 수 있어요"><Trash2 size={13} />삭제</button></div>
      </div> : platform === "web" ? <PageSettings page={pageFrame} onChange={setPage} brand={pageBrand(doc)} focus={focus?.node === "page" ? focus : undefined} /> : <div className="lb-selection-hint"><Frame size={24} strokeWidth={1} /><p>레이어를 선택하면<br />배치와 간격을 조정할 수 있어요.</p></div>}
    </aside><div className="lb-stage-area" data-trash={trash ? true : undefined} onDragOver={trackTrash} onDrop={dropInTrash}>
      {trash && <div className="lb-trash-hint" role="status"><Trash2 size={14} />여기서 놓으면 레이어가 삭제돼요</div>}
      {notice && !removed && !trash && <div className="lb-toast" role="status">{notice}{fills.has(doc) && notice.includes("채웠어요") && <button onClick={another}>다른 안 보기</button>}{(notice.includes("불러왔어요") || notice.includes("채웠어요")) && <button onClick={() => { undo(); setNotice(""); }}>되돌리기</button>}{siteBackup && /사이트를 만들었어요|다른 배치로/.test(notice) && site?.source?.snapshot && <button onClick={reroll}>또 다른 안</button>}{siteBackup && /사이트를 만들었어요|동기화했어요|페이지를 삭제했어요|다른 배치로/.test(notice) && <button onClick={undoSite}>되돌리기</button>}</div>}{removed && !trash && <div className="lb-toast" role="status">‘{removed}’ 레이어를 삭제했어요<button onClick={() => { undo(); setRemoved(null); }}>되돌리기</button></div>}{startOpen && ready && <StartSheet platform={platform} replacing={doc.nodes.length > 1} brand={pageBrand(doc) === "Brand" ? "" : pageBrand(doc)} onSurprise={brand => fill(null, true, brand)} onRecipe={(key, brand) => fill(key, true, brand)} onDocs={multi ? () => { setStartOpen(false); setImportOpen("create"); } : undefined} onClose={() => setStartOpen(false)} />}<div className="lb-stage-description" data-hint={doc.nodes.length > 1 || undefined}><span>{doc.nodes.length > 1 ? "고칠 글자나 사진을 화면에서 누르면, 왼쪽에 그 칸이 바로 열려요." : platform === "app" ? "폰 프레임에서 바로 구성하세요." : device === "desktop" ? "PC와 모바일을 나란히 보며 만드세요. PC에서 넣은 구역은 모바일에도 들어가요." : "같은 구조, 다른 배치. 여기서 바꾼 값은 모바일에만 적용돼요."}</span>{emptyCells.length > 0 && <button type="button" className="lb-empty-note" onClick={e => openLibrary(e.currentTarget, emptyCells[0].id)}>빈 칸 {emptyCells.length}개 · 채우기</button>}<small>{ready ? status : "불러오는 중"}</small></div><div className={`lb-artboards ${platform === "web" ? "lb-compare" : ""}`}>
      {platform === "web" && <DeviceArtboard mobile={false} active={device === "desktop" || column} onActivate={() => setDevice(column ? "mobile" : "desktop")} onClear={() => setSelected("")} onPage={part => { setSelected(""); setFocus({ node: "page", part, at: ++focusCount.current }); }} onResize={beginResize} resizing={resizing} doc={doc} selected={selected} onSelect={(id, part) => selectFrom(id, part, column)} onStyle={(id, kind, el) => { if (presetSets[kind]) setPicker({ kind, node: id, anchor: anchorOf(el) }); }} onDrag={beginDrag} hint={hint} onHint={trackHint} onDropHint={dropAtHint} onLeave={() => { setHint(null); setImageOver(null); }} removing={trash} imageOver={imageOver} headerPreview={headerPreview ? selected : ""} onAdd={openLibrary} suggest={suggestions} onQuick={quickAdd} toTop={toTop} />}
      {<DeviceArtboard mobile active={device === "mobile"} onActivate={() => setDevice("mobile")} onClear={() => setSelected("")} onPage={() => undefined} onStyle={(id, kind, el) => { if (presetSets[kind]) setPicker({ kind, node: id, anchor: anchorOf(el) }); }} onResize={beginResize} resizing={resizing} doc={doc} selected={selected} onSelect={(id, part) => selectFrom(id, part, true)} onDrag={beginDrag} hint={hint} onHint={trackHint} onDropHint={dropAtHint} onLeave={() => { setHint(null); setImageOver(null); }} removing={trash} imageOver={imageOver} headerPreview={headerPreview ? selected : ""} onAdd={openLibrary} suggest={suggestions} onQuick={quickAdd} toTop={toTop} />}
    </div><div className="lb-stage-footer"><span><Frame size={12} />{platform === "app" ? "iPhone SE · 375 × 667" : "PC 1440 × 1024 · iPhone SE 375 × 667"}</span>{platform === "web" && <small>화면을 누르면 그 화면을 편집해요</small>}</div></div></div>
    {exporting && <div ref={exportStage} className="lb-export-stage" aria-hidden inert>
      {(["desktop", "mobile"] as const).filter(d => platform === "web" || d === "mobile").map(d => <DeviceArtboard key={d} mobile={d === "mobile"} active={false} onActivate={NOOP} onClear={NOOP} onPage={NOOP} onStyle={NOOP} onResize={NOOP} resizing={null} doc={exportDoc ?? doc} selected="" onSelect={NOOP} onDrag={NOOP} hint={null} onHint={NOOP} onDropHint={NOOP} onLeave={NOOP} removing={null} imageOver={null} headerPreview="" onAdd={NOOP} suggest={[]} onQuick={NOOP} toTop={0} />)}
    </div>}
  </div>;
}

function Numeric({ label, value, min = 0, max = 1440, onChange }: { label: string; value: number; min?: number; max?: number; onChange: (n: number) => void }) {
  return <label className="lb-field">{label}<span className="lb-number"><input type="number" aria-label={label} min={min} max={max} value={value} onChange={e => { if (e.target.value !== "") onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value))))); }} /><small>{label === "열 개수" ? "열" : "px"}</small></span></label>;
}
function InsetsEditor({ label, value, onChange }: { label: string; value: Insets; onChange: (n: Insets) => void }) {
  return <fieldset className="lb-insets"><legend>{label}</legend><div>{["위", "오른쪽", "아래", "왼쪽"].map((side, i) => <label key={side}><input aria-label={`${label} ${side}`} type="number" min={0} max={1440} value={value[i]} onChange={e => { if (e.target.value === "") return; const next: Insets = [...value]; next[i] = Math.max(0, Math.min(1440, Math.round(Number(e.target.value)))); onChange(next); }} /><span>{side}</span></label>)}</div></fieldset>;
}

const NOOP = () => undefined;
type ExportKind = "react" | "html" | "markdown" | "site";
const EXPORTS: { format: ExportKind; name: string; note: string; icon: typeof Code2 }[] = [
  { format: "react", name: "React 프로젝트", note: "개발자용 · Vite + React ZIP, 섹션별 컴포넌트", icon: Code2 },
  { format: "markdown", name: "AI용 브리프", note: "바이브코딩용 · AI에게 붙여 넣는 MD 파일", icon: Bot },
  { format: "html", name: "HTML 폴더", note: "index.html · 토큰 CSS · 이미지 ZIP", icon: FileCode2 },
];
function DeviceArtboard({ mobile, active, onActivate, onClear, onPage, onStyle, onResize, resizing, doc, selected, onSelect, onDrag, onAdd, suggest, onQuick, toTop, headerPreview, hint, onHint, onDropHint, onLeave, removing, imageOver }: {
  headerPreview: string; mobile: boolean; active: boolean; onActivate: () => void; onClear: () => void; onPage: (part: string) => void; resizing: Resizing | null;
  onStyle: (id: string, kind: LayoutKind, handle: Element) => void;
  onResize: (e: React.PointerEvent, id: string, axis: HandleAxis, box: DOMRect, scale: number, narrow: boolean) => void; doc: LayoutDocument; selected: string; onSelect: (id: string, part?: string) => void;
  onDrag: (e: DragEvent, payload: { id: string }) => void; onAdd: (el: Element, target: string) => void; suggest: LayoutKind[]; onQuick: (kind: LayoutKind) => void; toTop: number;
  hint: DropHint | null; onHint: (e: DragEvent, mobile: boolean) => void; onDropHint: (e: DragEvent, mobile: boolean) => void; onLeave: () => void; removing: string | null; imageOver: ImageSlot | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const scroll = useRef({ speed: 0, last: 0, frame: 0 });
  const [scale, setScale] = useState(.4);
  const width = mobile ? 375 : 1440, height = mobile ? 667 : 1024;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => setScale(Math.max(.08, Math.min(1, (el.clientWidth - (mobile ? 34 : 28)) / width, (el.clientHeight - (mobile ? 130 : 90)) / height)));
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  }, [width, height, mobile]);
  useEffect(() => () => cancelAnimationFrame(scroll.current.frame), []);
  useEffect(() => { if (viewport.current) viewport.current.scrollTop = 0; }, [toTop]);
  // Holding a dragged layer near the top or bottom of the screen (or just past it) scrolls the page.
  // dragover keeps firing while the pointer rests, and the loop stops once it goes quiet.
  function edgeScroll(e: DragEvent) {
    const box = screen.current?.getBoundingClientRect(), frame = shell.current?.getBoundingClientRect(); if (!box || !frame) return;
    const zone = Math.min(72, box.height / 4);
    // Past the device frame is the delete zone, so scrolling stops at the bezel.
    const inFrame = e.clientX >= frame.left && e.clientX <= frame.right && e.clientY >= frame.top && e.clientY <= frame.bottom;
    const depth = !inFrame ? 0 : e.clientY < box.top + zone ? e.clientY - (box.top + zone) : e.clientY > box.bottom - zone ? e.clientY - (box.bottom - zone) : 0;
    const state = scroll.current;
    state.speed = Math.max(-1, Math.min(1, depth / zone)) * 18 / scale; state.last = performance.now();
    if (!state.speed || state.frame) return;
    const step = () => {
      const el = viewport.current;
      if (!el || !state.speed || performance.now() - state.last > 160) { state.frame = 0; return; }
      el.scrollTop += state.speed; state.frame = requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);
  }
  const frame = pageOf(doc);
  const column = !mobile && frame.mode === "column";
  // The PC artboard of a mobile-first column renders the phone layout inside the column.
  const narrow = mobile || column;
  // Contained pages keep backgrounds full width and pad page-level content in to the container edge.
  const gutter = !mobile && frame.mode === "contained" ? `max(0px, calc((100% - ${frame.maxWidth}px) / 2))` : "";
  // On PC a header placed left or right leaves the flow and becomes a column beside the page.
  const footerMenu = (() => { const header = doc.nodes.find(n => n.kind === "header"); return header ? headerOf(header, doc.menu).items : headerItems; })();
  const sideNode = narrow ? undefined : doc.nodes.find(n => n.kind === "header" && !resolveLayout(n, false).hidden && headerOf(n, doc.menu).placement !== "top");
  // A top header at page level stays on screen while the page scrolls when its setting for this screen says so.
  const stuck = (n: LayoutNode, parent: string | null) => { if (n.kind !== "header" || parent) return false; const h = headerOf(n, doc.menu); return h.placement === "top" && (narrow ? h.mobileScroll : h.scroll) === "sticky"; };
  function render(nodes: LayoutNode[], parent: string | null): React.ReactNode {
    return nodes.map(n => {
      const s = resolveLayout(n, narrow);
      if (s.hidden) return null;
      const contain = gutter && !parent && !n.bleed;
      // Components that paint their own full-width background pull only their content in to the container.
      const ownGutter = gutterKinds.has(n.kind);
      // Cards, CTAs and footers draw their own background, so the layer padding becomes their inner spacing.
      const selfPadded = paddedComponent(n.kind);
      const g = contain ? ` + ${gutter}` : "";
      const parentStyle = parent ? resolveLayout(findLayoutNode(doc.nodes, parent)!, narrow) : undefined;
      // Inside a swipe strip each child keeps its own width (fixed, or most of the strip) and snaps.
      const inSwipe = !!parentStyle?.swipe;
      const layout: CSSProperties = { ...layoutFlow(s, height), gap: s.gap, alignItems: s.align === "start" ? "flex-start" : s.align === "end" ? "flex-end" : s.align, justifyContent: s.justify === "start" ? "flex-start" : s.justify === "end" ? "flex-end" : s.justify, padding: selfPadded ? 0 : contain && !ownGutter ? `${s.padding[0]}px calc(${s.padding[1]}px + ${gutter}) ${s.padding[2]}px calc(${s.padding[3]}px + ${gutter})` : s.padding.map(v => `${v}px`).join(" "), margin: s.margin.map(v => `${v}px`).join(" "), width: s.sizing === "fixed" ? s.width : inSwipe ? "80%" : undefined, flexGrow: parent && s.sizing === "fill" && !inSwipe ? 1 : 0, flexShrink: inSwipe ? 0 : undefined, scrollSnapAlign: inSwipe ? "start" : undefined, flexBasis: s.sizing === "fill" && parentStyle?.direction === "row" && !inSwipe ? 0 : undefined, ...(contain && ownGutter ? { "--lb-gutter": gutter } : {}),
        ...(selfPadded ? { "--np-t": `${s.padding[0]}px`, "--np-r": `calc(${s.padding[1]}px${g})`, "--np-b": `${s.padding[2]}px`, "--np-l": `calc(${s.padding[3]}px${g})` } : {}), ...(n.kind === "floating" ? floatPos(withFloatingDefaults(n.floating), narrow) : {}), ...(isOverlayBlock(n.kind) ? { position: "absolute", inset: 0 } : {}) } as CSSProperties;
      const marked = hint?.target === n.id ? hint.edge : undefined;
      return <div key={n.id} data-id={n.id} data-anchor={n.anchor} data-parent={parent ?? undefined} data-drop={marked === "inside" ? "inside" : undefined} data-removing={removing === n.id || undefined} data-image-over={imageOver?.node === n.id ? imageOver.slot : undefined} className={`lb-layout-node lb-kind-${n.kind} ${selected === n.id && active ? "is-selected" : ""}${stuck(n, parent) ? " lb-sticky" : ""}`} style={layout}
        onClickCapture={e => {
          // Capture runs before the frames' own buttons swallow the click, so a part can still be picked.
          if ((e.target as HTMLElement).closest(".lb-layout-node") !== e.currentTarget) return;
          onSelect(n.id, (e.target as HTMLElement).closest<HTMLElement>("[data-edit]")?.dataset.edit);
        }} onClick={e => e.stopPropagation()}>
        <div className="lb-node-label" draggable title={presetSets[n.kind] ? "클릭: 스타일 바꾸기 · 끌기: 옮기기" : "끌어서 옮기기"} data-styles={presetSets[n.kind] ? true : undefined} onDragStart={e => onDrag(e, { id: n.id })} onClick={e => onStyle(n.id, n.kind, e.currentTarget)}><GripVertical size={13} />{n.name}{presetSets[n.kind] && <ChevronDown size={12} />}</div>
        {selected === n.id && active && n.kind !== "floating" && !isOverlayBlock(n.kind) && <ResizeHandles width={!!parent && !isComponentKind(n.kind)} padding={s.padding} margin={s.margin} size={resizing?.id === n.id ? resizing : null} onStart={(e, axis) => onResize(e, n.id, axis, (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(), scale, narrow)} />}
        {(marked === "before" || marked === "after") && <div className="lb-drop-line" data-edge={marked} data-axis={hint!.axis}><span>여기에 놓기</span></div>}
        {n.kind === "header" ? <HeaderFrame config={headerOf(n, doc.menu)} mobile={narrow} preview={headerPreview === n.id} /> : n.kind === "hero" ? <HeroFrame config={withHeroDefaults(n.hero)} mobile={narrow} viewport={height} />
          : n.kind === "cards" ? <CardsFrame config={withCardsDefaults(n.cards)} mobile={narrow} />
          : n.kind === "cta" ? <CtaFrame config={withCtaDefaults(n.cta)} mobile={narrow} />
          : n.kind === "footer" ? <FooterFrame config={withFooterDefaults(n.footer)} menu={footerMenu} mobile={narrow} />
          : n.kind === "floating" ? <FloatingFrame config={withFloatingDefaults(n.floating)} mobile={narrow} />
          : specOf(n.kind) ? <BlockFrame kind={n.kind} config={withBlockDefaults(specOf(n.kind)!, n.block)} mobile={narrow} /> : n.children.length ? render(n.children, n.id) : <button type="button" className="lb-drop-placeholder" onClick={e => { e.stopPropagation(); onAdd(e.currentTarget, n.id); }}><Plus size={24} strokeWidth={1} /><span>{n.kind === "section" ? "비어 있어요 · 눌러서 구역 추가" : "빈 칸 · 눌러서 내용 넣기"}</span></button>}
        {/* Detail modals: hidden here, opened in the preview and (by :target) in the exported site. */}
        {n.details && Object.entries(n.details).map(([key, md]) => <div key={key} className="coa-modal" data-detail={key} aria-hidden><div className="coa-modal-card" style={surfaceVars("bk", "surface") as CSSProperties}><span className="coa-modal-close" aria-label="닫기">×</span><MarkdownView md={md} /></div></div>)}
      </div>;
    });
  }
  // Floating layers stay pinned to the screen, so they render in an overlay above the scrolling page.
  // Layers like popups and toasts would cover the page while editing, so they open only while selected
  // (the scroll progress marker is small enough to stay); the rest wait as chips in a corner.
  const floating = (n: LayoutNode) => n.kind === "floating" || isOverlayBlock(n.kind);
  const shown = (n: LayoutNode) => n.kind === "floating" || n.kind === "progress" || n.id === selected;
  const floats = doc.nodes.filter(n => floating(n) && shown(n));
  const parked = doc.nodes.filter(n => floating(n) && !shown(n));
  const flow = doc.nodes.filter(n => n !== sideNode && !floating(n));
  const page = <>{render(flow, null)}{hint?.edge === "end" && <div className="lb-drop-line lb-drop-end" data-axis="y"><span>여기에 놓기</span></div>}{!doc.nodes.length && <div className="lb-start"><Frame size={44} strokeWidth={1} /><h2>{mobile ? "나의 첫 앱 화면" : "나의 첫 웹 페이지"}</h2><p>상단 메뉴, 첫 화면 같은 구역을 쌓거나<br />레이아웃으로 칸을 나눠 채워 보세요.</p><button onClick={e => { e.stopPropagation(); onAdd(e.currentTarget, ""); }}><Plus size={17} />첫 구역 추가</button></div>}<div className="lb-page-add-row"><button className="lb-page-add" aria-haspopup="dialog" onClick={e => { e.stopPropagation(); onAdd(e.currentTarget, ""); }}><Plus size={18} strokeWidth={2.4} /><span>구역 추가</span></button>{suggest.length > 0 && <div className="lb-quick-row"><small>다음에 넣기 좋은 구역</small>{suggest.map(kind => <button key={kind} type="button" title="기본 스타일로 바로 추가" onClick={e => { e.stopPropagation(); onQuick(kind); }}><Plus size={12} />{plainNames[kind] ?? kindNames[kind]}</button>)}</div>}</div>{gutter && <div className="lb-container-guide" style={{ width: frame.maxWidth }} aria-hidden />}</>;
  return <div className={`lb-device-area ${active ? "active" : ""}`} ref={ref} onDragOverCapture={edgeScroll}><button className="lb-artboard-title" onClick={onActivate}>{mobile ? <Smartphone size={13} /> : <Monitor size={13} />}<strong>{mobile ? "iPhone SE" : "Desktop"}</strong><span>{width} × {height}</span>{active && <Check size={12} />}<small>{Math.round(scale * 100)}%</small></button><div className={`lb-device-shell ${mobile ? "lb-phone" : "lb-monitor"}`} ref={shell} style={{ width: width * scale + (mobile ? 24 : 20), height: height * scale + (mobile ? 94 : 44) }}>
    {mobile ? <div className="lb-phone-speaker" /> : <div className="lb-monitor-camera" />}<div className="lb-scaled-viewport" ref={screen} style={{ width: width * scale, height: height * scale }}><div className="lb-viewport" ref={viewport} data-device={mobile ? "mobile" : "desktop"} style={{ width, height, transform: `scale(${scale})`, "--lb-scale": scale, "--lb-vh": `${height}px` } as CSSProperties} onClick={() => { onActivate(); onClear(); }}
      onDragOver={e => onHint(e, narrow)} onDrop={e => onDropHint(e, narrow)} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) onLeave(); }}><div className="lb-page-content" data-page={mobile ? undefined : frame.mode}>{column ? <ColumnPage frame={frame} brand={pageBrand(doc)} onPart={onPage}>{page}</ColumnPage>
        : sideNode ? <div className="lb-page-split" data-side={headerOf(sideNode, doc.menu).placement}>{render([sideNode], null)}<div className="lb-page-main">{page}</div></div> : page}</div></div>
      {parked.length > 0 && <div className="lb-overlay-chips" data-compact={mobile || undefined}>{parked.map(n => { const Icon = kindIcons[n.kind]; return <button key={n.id} type="button" title={`${n.name} · 눌러서 펼쳐 보고 편집하기`} onClick={e => { e.stopPropagation(); onSelect(n.id); }}><Icon size={12} /><span>{n.name}</span></button>; })}</div>}
      {floats.length > 0 && <div className="lb-overlay" style={{ width, height, transform: `scale(${scale})`, "--lb-scale": scale } as CSSProperties}>
        <div className="lb-overlay-frame" style={column ? { width: frame.maxWidth, ...(frame.aside ? { marginLeft: `calc((100% - ${frame.maxWidth + asideSpan}px) / 2 + ${asideSpan}px)` } : {}) } : undefined}>{render(floats, null)}</div></div>}
      {!mobile && hint?.edge === "side" && <div className="lb-side-zone" data-side={hint.side}><span>{hint.side === "left" ? "왼쪽" : "오른쪽"} 사이드 내비로 놓기</span></div>}</div>{mobile ? <div className="lb-phone-home" /> : <div className="lb-monitor-foot" />}</div></div>;
}

// Handles on the selected layer. Inside the bottom edge (blue): height, which for components means
// padding. Outside the top and bottom edges (orange): margins. Right edge and corner: width inside a
// parent. The padding and margin areas are tinted so the drag shows what it changes.
function ResizeHandles({ width, padding, margin, size, onStart }: { width: boolean; padding: Insets; margin: Insets; size: Resizing | null; onStart: (e: React.PointerEvent, axis: HandleAxis) => void }) {
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return <>
    <span className="lb-pad-box" aria-hidden style={{ borderWidth: padding.map(v => `${v}px`).join(" ") }} />
    <span className="lb-margin-box" aria-hidden style={{ top: -margin[0], right: -margin[1], bottom: -margin[2], left: -margin[3], borderWidth: margin.map(v => `${v}px`).join(" ") }} />
    <div className="lb-resize lb-resize-y" title="끌어서 높이 · 안쪽 여백(패딩) 조절" onPointerDown={e => onStart(e, "y")} onClick={stop} />
    <div className="lb-margin-handle" data-edge="top" title="끌어서 위 바깥 여백(마진) 조절" style={{ top: -margin[0] }} onPointerDown={e => onStart(e, "mt")} onClick={stop} />
    <div className="lb-margin-handle" data-edge="bottom" title="끌어서 아래 바깥 여백(마진) 조절" style={{ bottom: -margin[2] }} onPointerDown={e => onStart(e, "mb")} onClick={stop} />
    {width && <><div className="lb-resize lb-resize-x" title="끌어서 너비 조절" onPointerDown={e => onStart(e, "x")} onClick={stop} />
      <div className="lb-resize lb-resize-xy" title="끌어서 너비와 높이 조절" onPointerDown={e => onStart(e, "xy")} onClick={stop} /></>}
    {size && <span className="lb-resize-size">{size.label ?? `${size.w} × ${size.h}`}</span>}
  </>;
}

// A fixed QR-looking placeholder: finder-like corners and a scattered middle.
const qrPattern = [1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1].map(Boolean);
// Mobile-first PC page: the phone layout centered on a backdrop, optionally beside a sticky brand panel.
// Every part of the panel is page content: clicking one opens its field in the page settings.
function ColumnPage({ frame, brand, onPart, children }: { frame: PageFrame; brand: string; onPart: (part: string) => void; children: React.ReactNode }) {
  const [bg, fg, muted] = surfaceColors[frame.backdrop];
  return <div className="lb-page-column-wrap" style={{ "--lb-backdrop": bg, "--lb-backdrop-fg": fg, "--lb-backdrop-muted": muted, "--lb-col": `${frame.maxWidth}px` } as CSSProperties}
    onClick={e => { const part = (e.target as HTMLElement).closest<HTMLElement>("[data-edit]")?.dataset.edit; if (part && !(e.target as HTMLElement).closest(".lb-page-column")) { e.stopPropagation(); onPart(part); } }}>
    {frame.aside && <aside className="lb-page-aside" data-edit="backdrop" data-align={frame.asideAlign}>
      {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL from the user's drop */}
      <strong className="lb-aside-logo" data-edit="aside-logo" data-image-drop="aside">{frame.asideImage ? <img src={frame.asideImage} alt={frame.asideLogo || brand} draggable={false} /> : frame.asideLogo || brand}</strong>
      {frame.asideTitle && <h2 data-edit="aside-title">{frame.asideTitle}</h2>}
      {frame.asideText && <p data-edit="aside-text">{frame.asideText}</p>}
      {frame.asideCta && <span className="lb-aside-cta" data-edit="aside-cta">{frame.asideCta}</span>}
      {frame.asideQr && <span className="lb-page-qr" data-edit="aside-qr">{qrPattern.map((on, i) => <i key={i} data-on={on || undefined} />)}</span>}
      {frame.asideStores && <div className="lb-page-stores" data-edit="aside-stores"><span>App Store</span><span>Google Play</span></div>}</aside>}
    <div className="lb-page-column">{children}</div>
  </div>;
}
