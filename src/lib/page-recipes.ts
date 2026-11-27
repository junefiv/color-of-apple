import { withFooterDefaults } from "./footer-config";
import { headerItems, type HeaderMenuItem, type HeaderMobileMenu } from "./header-config";
import { headerOf, presetSets } from "./layout-presets";
import { kindNames, newLayoutNode, type LayoutKind, type LayoutNode } from "./page-layout";
import { legacyMenuLabels, menuNames, recipeCopy } from "./page-recipe-copy";

// Ready-made page compositions for people who do not want to pick sections one by one: the builder
// offers them when a page is new, and auto-complete draws one for any purpose.
//
// A recipe is the usual shape of a page for one purpose: an ordered list of slots. Each slot names the
// sections that can fill that place and how often a page has it. Picking a recipe by name gives its
// typical page; every further take draws the slots again, so the structure changes while the order
// stays that of a normal page. Each section also draws one of its styles and one set of copy written
// for the recipe's purpose.
//
// `pick` lists the styles a section may take; the first is the typical one and "default" stands for the
// component as it comes. Without `pick`, any of its styles may be drawn.
export type RecipeStep = { kind: LayoutKind; pick?: string[] };
type Slot = { chance: number; of: RecipeStep[] };
export type RecipePlatform = "web" | "app";
// `copy` names the set of texts in page-recipe-copy.ts written for this purpose.
// `tones` are the place-type choices under a purpose, each leading to a narrower recipe; a `hidden` recipe is
// reached only that way and is not listed on its own.
export type RecipeTone = { label: string; recipe: string };
export type PageRecipe = { key: string; name: string; note: string; platform: RecipePlatform; steps: RecipeStep[]; slots?: Slot[]; min?: number; copy?: string; tones?: RecipeTone[]; hidden?: boolean };

const s = (kind: LayoutKind, ...pick: string[]): RecipeStep => (pick.length ? { kind, pick } : { kind });
const slot = (chance: number, ...of: RecipeStep[]): Slot => ({ chance, of });
// A slot most pages have counts as part of the typical page.
const TYPICAL = .6;
function typical(slots: Slot[]): RecipeStep[] {
  const used = new Set<LayoutKind>();
  return slots.flatMap(({ chance, of }) => {
    const step = chance >= TYPICAL ? of.find(option => !used.has(option.kind)) : undefined;
    if (!step) return [];
    used.add(step.kind);
    return [step];
  });
}
const recipe = (key: string, name: string, note: string, platform: RecipePlatform, min: number, slots: Slot[], more: { copy?: string; tones?: RecipeTone[]; hidden?: boolean } = {}): PageRecipe =>
  ({ key, name, note, platform, min, slots, steps: typical(slots), copy: key, ...more });

const webHeader = (...pick: string[]) => slot(1, s("header", ...pick, "default"));
const tabbar = slot(1, s("floating", "tabbar"));

export const pageRecipes: PageRecipe[] = [
  // The six purposes offered in the start sheet: what the page is for, not what trade its owner is in.
  recipe("intro", "소개 페이지", "우리가 누구인지 알리기", "web", 7, [
    webHeader("minimal", "center", "corporate"), slot(1, s("hero", "default", "split", "text", "brand")),
    slot(.9, s("split", "zigzag", "left", "boxed"), s("about", "greeting", "values")), slot(.6, s("gallery", "grid", "masonry", "wide"), s("cards", "grid", "overlay", "list"), s("stats")),
    slot(.45, s("cards", "features", "grid"), s("steps", "row", "cards"), s("team")), slot(.7, s("reviews", "grid", "quote", "slider"), s("logos", "plain", "box")),
    slot(.3, s("faq", "split", "cards")), slot(.9, s("location", "left", "top"), s("cta", "contacts", "boxed", "split")), slot(1, s("footer", "info", "columns", "minimal"))],
    { tones: [{ label: "가게", recipe: "shop" }, { label: "회사", recipe: "company" }, { label: "개인 · 팀", recipe: "person" }] }),
  recipe("offer", "상품 · 서비스 소개", "무엇을 제공하는지 보여 주기", "web", 7, [
    webHeader("minimal", "commerce", "center"), slot(1, s("hero", "split", "default", "brand", "text")),
    slot(1, s("cards", "features", "grid", "overlay"), s("tabs")), slot(.7, s("split", "zigzag", "left", "bigphoto"), s("gallery", "grid", "wide"), s("video", "contained", "split")),
    slot(.5, s("steps", "row", "cards"), s("stats"), s("logos", "plain", "box", "line")), slot(.5, s("pricing"), s("table", "compare", "cards")),
    slot(.7, s("reviews", "grid", "slider", "quote")), slot(.4, s("faq", "split", "cards", "numbered")), slot(1, s("cta", "band", "boxed", "split")), slot(1, s("footer", "columns", "info", "minimal"))],
    { tones: [{ label: "상품", recipe: "store" }, { label: "서비스 · 앱", recipe: "service" }] }),
  recipe("menu", "메뉴 · 가격 안내", "무엇을 얼마에 하는지 알리기", "web", 7, [
    webHeader("minimal", "center"), slot(1, s("hero", "default", "split", "band", "brand")),
    slot(1, s("table", "line", "striped", "cards"), s("pricing"), s("cards", "list", "grid")), slot(.6, s("gallery", "grid", "masonry"), s("cards", "grid", "overlay", "slider")),
    slot(.4, s("promo", "card", "strip", "split"), s("steps", "row", "cards")), slot(.6, s("reviews", "grid", "slider", "quote")),
    slot(.35, s("faq", "split", "cards")), slot(.4, s("cta", "contacts", "band", "boxed")), slot(1, s("location", "left", "top")), slot(1, s("footer", "info", "minimal", "brand"))]),
  recipe("promo", "프로모션 랜딩", "할인 · 이벤트 · 출시 알리기", "web", 7, [
    webHeader("minimal", "commerce"), slot(1, s("hero", "brand", "band", "default", "split")),
    slot(.9, s("promo", "split", "card", "strip"), s("coupons")), slot(.9, s("cards", "grid", "overlay", "list"), s("productlist", "shop", "minimal")),
    slot(.5, s("steps", "row", "cards"), s("faq", "split", "cards", "numbered")), slot(.7, s("reviews", "slider", "grid", "quote"), s("stats")),
    slot(.9, s("cta", "countdown", "band", "boxed", "split")), slot(1, s("footer", "minimal", "info"))]),
  recipe("event", "행사 · 모집 안내", "일시와 장소를 알리고 신청받기", "web", 7, [
    webHeader("minimal", "center"), slot(1, s("hero", "brand", "default", "band", "split")),
    slot(.8, s("split", "left", "zigzag", "boxed"), s("about", "greeting", "values")), slot(1, s("steps", "timeline", "row", "cards"), s("table", "line", "striped")),
    slot(.7, s("team", "circle", "grid"), s("cards", "grid", "list", "features")), slot(.5, s("stats"), s("gallery", "grid", "masonry"), s("reviews", "quote", "grid")),
    slot(.6, s("faq", "split", "numbered", "cards")), slot(.7, s("location", "left", "top")), slot(1, s("cta", "countdown", "band", "boxed", "split")), slot(1, s("footer", "minimal", "info"))]),
  recipe("portfolio", "포트폴리오", "작업물을 보여 주고 문의 받기", "web", 6, [
    webHeader("center", "minimal"), slot(1, s("hero", "text", "split", "default")),
    slot(1, s("gallery", "masonry", "wide", "grid"), s("cards", "stagger", "overlay")), slot(.6, s("cards", "stagger", "overlay", "grid"), s("split", "bigphoto", "zigzag"), s("compare")),
    slot(.5, s("about", "greeting"), s("stats"), s("steps", "row", "cards")), slot(.7, s("reviews", "quote", "grid"), s("logos", "plain", "line")),
    slot(.85, s("cta", "contacts", "boxed", "split", "band")), slot(1, s("footer", "minimal", "poster"))]),

  // Narrower takes on a purpose, reached through its place-type choices rather than listed on their own.
  recipe("shop", "소개 페이지 · 가게", "동네 가게 · 매장을 알리는 페이지", "web", 7, [
    webHeader("minimal", "center"), slot(1, s("hero", "default", "split", "brand", "band")),
    slot(.8, s("split", "zigzag", "left", "boxed", "bigphoto")), slot(.7, s("gallery", "grid", "masonry", "wide"), s("cards", "grid", "overlay", "list")),
    slot(.45, s("cards", "grid", "list", "slider"), s("promo", "card", "split", "strip"), s("steps", "row", "cards")), slot(.75, s("reviews", "grid", "quote", "slider")),
    slot(.3, s("faq", "split", "cards"), s("newsletter", "inline", "center", "card")), slot(1, s("location", "left", "top")), slot(1, s("footer", "info", "minimal", "brand"))], { hidden: true }),
  recipe("company", "소개 페이지 · 회사", "회사 · 팀 · 오시는 길", "web", 7, [
    webHeader("corporate", "minimal"), slot(1, s("hero", "default", "notice", "split", "text")),
    slot(.8, s("about", "values", "greeting"), s("split", "left", "zigzag")), slot(.7, s("stats"), s("logos", "box", "line", "plain")),
    slot(.7, s("split", "left", "zigzag", "bigphoto"), s("cards", "features", "grid"), s("steps", "years", "timeline")), slot(.6, s("team"), s("reviews", "quote", "grid")),
    slot(.4, s("cards", "board", "list"), s("faq", "split", "numbered")), slot(.8, s("location", "left", "top"), s("cta", "contacts", "split", "boxed")), slot(1, s("footer", "columns", "info"))], { hidden: true }),
  recipe("person", "소개 페이지 · 개인 · 팀", "나와 우리 팀을 알리는 페이지", "web", 6, [
    webHeader("minimal", "center"), slot(1, s("hero", "text", "split", "default")),
    slot(.9, s("about", "greeting"), s("split", "left", "zigzag")), slot(.7, s("cards", "grid", "features", "stagger"), s("gallery", "masonry", "grid")),
    slot(.5, s("steps", "timeline", "years", "row"), s("stats")), slot(.5, s("reviews", "quote", "grid"), s("logos", "plain", "line")),
    slot(1, s("cta", "contacts", "boxed", "split")), slot(1, s("footer", "minimal", "info"))], { hidden: true }),
  recipe("service", "상품 · 서비스 소개 · 서비스", "앱 · SaaS · 사이드 프로젝트", "web", 7, [
    webHeader("minimal", "center"), slot(1, s("hero", "split", "text", "default", "brand")),
    slot(.7, s("logos", "plain", "box", "line"), s("stats"), s("marquee", "logos", "keywords")), slot(1, s("cards", "features", "grid", "stats"), s("tabs"), s("split", "zigzag", "left", "boxed")),
    slot(.7, s("steps", "row", "cards"), s("split", "zigzag", "left"), s("video", "contained", "split")), slot(.6, s("pricing"), s("table", "compare", "cards")),
    slot(.6, s("faq", "split", "cards", "numbered"), s("reviews", "grid", "quote")), slot(.4, s("reviews", "grid", "slider"), s("team")),
    slot(.85, s("cta", "boxed", "band", "split"), s("newsletter", "center", "card", "inline")), slot(1, s("footer", "columns", "minimal", "newsletter"))], { hidden: true }),
  // A one-page site cannot take orders, so this one shows the products and points to where they are sold.
  recipe("store", "상품 · 서비스 소개 · 상품", "상품 · 특징 · 후기 · 구매처", "web", 7, [
    webHeader("commerce", "minimal"), slot(1, s("hero", "split", "band", "brand", "default")),
    slot(1, s("cards", "grid", "overlay", "slider", "list")), slot(.7, s("split", "zigzag", "left", "bigphoto"), s("gallery", "grid", "wide", "masonry")),
    slot(.5, s("promo", "strip", "card", "split"), s("steps", "row", "cards")), slot(.7, s("reviews", "grid", "slider", "quote")),
    slot(.4, s("faq", "split", "cards")), slot(1, s("cta", "band", "boxed", "split", "image")), slot(1, s("footer", "columns", "info", "minimal"))], { hidden: true }),

  recipe("app-home", "홈 화면", "검색 · 배너 · 바로가기 · 추천", "app", 4, [
    slot(1, s("header", "default"), s("appbar", "large", "center", "brand")), slot(.85, s("search", "pill", "box")), slot(.85, s("banners", "peek", "strip", "square")),
    slot(.8, s("iconmenu", "grid", "circle", "scroll")), slot(1, s("cards", "slider", "list", "grid"), s("ranking"), s("feed")), slot(.4, s("productlist", "shop", "minimal"), s("coupons"), s("notices")), tabbar]),
  recipe("app-shop", "쇼핑 홈", "검색 · 이벤트 · 상품 · 쿠폰", "app", 4, [
    slot(1, s("header", "default"), s("appbar", "center", "brand")), slot(.9, s("search", "pill", "box")), slot(.8, s("banners", "strip", "peek", "square")),
    slot(1, s("productlist", "shop", "minimal", "cart")), slot(.6, s("coupons"), s("ranking")), slot(.3, s("reviews", "slider", "grid"), s("cards", "slider", "list")), tabbar]),
  recipe("app-booking", "예약 화면", "날짜 선택 · 후기 · 위치", "app", 4, [
    slot(1, s("header", "default"), s("appbar", "center", "large")), slot(.6, s("banners", "square", "peek", "strip")), slot(1, s("booking", "stack", "split")),
    slot(.7, s("reviews", "slider", "grid"), s("coupons")), slot(.6, s("location", "top")), tabbar]),
  recipe("app-my", "마이페이지", "프로필 · 알림 · 설정", "app", 3, [
    slot(1, s("appbar", "large", "center", "brand")), slot(1, s("mypage")), slot(.7, s("notices"), s("coupons"), s("orderstatus")), slot(.3, s("coupons"), s("orderstatus"), s("ranking")), tabbar]),
  recipe("app-start", "시작 화면", "첫 실행 안내 · 로그인", "app", 2, [slot(1, s("onboarding")), slot(1, s("auth"))]),
];

// Auto-complete: the same idea without a stated purpose, so it draws from the broad shape of a
// landing page (or an app home) and uses copy that fits any subject.
export const AUTO_RECIPE_KEY = "auto";
const autoRecipes: Record<RecipePlatform, PageRecipe> = {
  web: recipe(AUTO_RECIPE_KEY, "자동 완성", "누를 때마다 다른 구성", "web", 7, [
    slot(1, s("header", "minimal", "center", "corporate", "commerce", "default")), slot(1, s("hero", "default", "split", "text", "brand", "band", "notice")),
    slot(.55, s("logos"), s("stats"), s("marquee", "logos", "keywords", "band")), slot(1, s("cards", "features", "grid", "overlay", "list", "stagger"), s("split"), s("steps"), s("tabs")),
    slot(.6, s("gallery"), s("video", "contained", "split"), s("cards", "slider", "overlay", "stagger"), s("split")), slot(.35, s("split"), s("steps"), s("tabs"), s("cards", "features", "grid")),
    slot(.75, s("reviews"), s("team"), s("faq")), slot(.4, s("pricing"), s("promo"), s("table", "compare", "cards")), slot(.45, s("location"), s("newsletter")),
    slot(.7, s("cta", "band", "boxed", "split", "banner", "image")), slot(1, s("footer", "info", "columns", "brand", "minimal", "newsletter", "cta"))], { copy: "general" }),
  app: recipe(AUTO_RECIPE_KEY, "자동 완성", "누를 때마다 다른 구성", "app", 4, [
    slot(1, s("header", "default"), s("appbar", "large", "center", "brand")), slot(.7, s("search", "pill", "box")), slot(.75, s("banners", "peek", "strip", "square")), slot(.65, s("iconmenu", "grid", "circle", "scroll")),
    slot(1, s("cards", "slider", "list", "grid"), s("productlist", "shop", "minimal", "cart"), s("ranking"), s("coupons"), s("reviews", "slider", "grid"), s("feed")),
    slot(.6, s("cards", "slider", "list"), s("productlist", "shop", "minimal"), s("ranking"), s("coupons"), s("feed")), slot(.25, s("coupons"), s("notices"), s("reviews", "slider", "grid")), tabbar], { copy: "general-app" }),
};

// The recipes listed in the start sheet for a platform.
export const recipesFor = (platform: RecipePlatform) => pageRecipes.filter(r => r.platform === platform && !r.hidden);
export const recipeByKey = (key: string) => pageRecipes.find(r => r.key === key);
// Plain words for the base sections, used wherever a name is shown to someone who may not know the jargon.
export const plainNames: Partial<Record<LayoutKind, string>> = { header: "상단 메뉴", hero: "첫 화면", cards: "카드", cta: "가입 · 문의 유도", footer: "하단 정보", floating: "떠 있는 버튼" };
// Section names shown under a recipe, in page order.
export const recipeSections = (recipe: PageRecipe) => recipe.steps.map(step => plainNames[step.kind] ?? kindNames[step.kind]);

const draw = <T>(list: T[], rand: () => number) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

// A random recipe for the platform, never the one just shown when there is another to show.
export function pickRecipe(platform: RecipePlatform, rand: () => number = Math.random, avoid?: string): PageRecipe {
  const all = recipesFor(platform);
  const others = all.filter(r => r.key !== avoid);
  return draw(others.length ? others : all, rand);
}

// One page drawn from a recipe's slots: which slots appear, and which section fills each. No section
// appears twice, and a draw too short to read as a page switches skipped slots on, picked at random.
export function drawSteps(recipe: PageRecipe, rand: () => number = Math.random): RecipeStep[] {
  const slots = recipe.slots;
  if (!slots) return recipe.steps;
  const on = slots.map(({ chance }) => rand() < chance);
  const steps = (): RecipeStep[] => {
    const used = new Set<LayoutKind>();
    return slots.flatMap(({ of }, i) => {
      const free = on[i] ? of.filter(step => !used.has(step.kind)) : [];
      if (!free.length) return [];
      const step = draw(free, rand);
      used.add(step.kind);
      return [step];
    });
  };
  let page = steps();
  for (let tries = 0; page.length < (recipe.min ?? 0) && tries < slots.length; tries++) {
    const off = on.flatMap((used, i) => (used ? [] : [i]));
    if (!off.length) break;
    on[draw(off, rand)] = true; page = steps();
  }
  return recipe.platform === "web" ? mixed(page, rand) : page;
}

// Varies the order of a web page's body. The header and the first screen stay on top and the closing
// section and footer stay at the end; in between, neighbours sometimes trade places, so a section moves
// one place at most and the page still reads in a normal order.
const SWAP = .35;
// Sections that belong near the end of a page: they may move down, never up.
const LATE = new Set<LayoutKind>(["faq", "location", "cta", "newsletter", "form"]);
function mixed(page: RecipeStep[], rand: () => number): RecipeStep[] {
  const next = [...page];
  for (let i = 2; i < next.length - 3; i++) {
    if (rand() < SWAP && !LATE.has(next[i + 1].kind)) { [next[i], next[i + 1]] = [next[i + 1], next[i]]; i++; }
  }
  return next;
}

// An auto-completed page: a fresh draw of the general shape, ready for buildRecipe to style.
export function autoRecipe(platform: RecipePlatform, rand: () => number = Math.random): PageRecipe {
  const base = autoRecipes[platform];
  return { ...base, slots: undefined, steps: drawSteps(base, rand) };
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => !!value && typeof value === "object" && !Array.isArray(value);
// Lays recipe copy over a component's settings. A list of objects is merged item by item onto the
// component's own list (its length and the other fields stay); anything else replaces the value.
function withCopy(config: Fields, copy: Fields): Fields {
  const next: Fields = { ...config };
  for (const [key, value] of Object.entries(copy)) {
    const own = config[key];
    next[key] = Array.isArray(value) && value.length > 0 && value.every(isFields) && Array.isArray(own) && own.every(isFields)
      ? own.map((item, i) => (value[i] ? { ...item, ...(value[i] as Fields) } : item))
      : value;
  }
  return next;
}
const baseKinds = new Set<LayoutKind>(["header", "hero", "cards", "cta", "footer", "floating"]);
function applyCopy(node: LayoutNode, copy: Fields): LayoutNode {
  if (baseKinds.has(node.kind)) return { ...node, [node.kind]: withCopy(node[node.kind as "hero"] as unknown as Fields, copy) };
  return node.block ? { ...node, block: withCopy(node.block, copy) as LayoutNode["block"] } : node;
}

// The menu of a one-page site: one entry per section on the page that has a menu name, in page order.
// A long page keeps its first entries and its last one, which is where contact and directions sit.
const MENU_MAX = 5;
export function menuFor(kinds: LayoutKind[], purpose = "general"): { label: string; kind: LayoutKind }[] {
  const seen = new Set<string>();
  const entries = kinds.flatMap(kind => {
    const label = menuNames[purpose]?.[kind] ?? menuNames.general[kind];
    if (!label || seen.has(label)) return [];
    seen.add(label);
    return [{ label, kind }];
  });
  return entries.length > MENU_MAX ? [...entries.slice(0, MENU_MAX - 1), entries[entries.length - 1]] : entries;
}
// Menu labels a fill may replace: the stock menu and every name a fill can write. A menu the person renamed is left alone.
const stockMenus = new Set([...headerItems.map(item => item.label), ...legacyMenuLabels, ...Object.values(menuNames).flatMap(names => Object.values(names))]);
// Gives a web page's header the one-page defaults: a flat menu of its own sections, and a bar that stays on
// top while scrolling unless the person already chose otherwise.
function onePageHeader(node: LayoutNode, raw: LayoutNode | undefined, kinds: LayoutKind[], purpose: string | undefined, menu: HeaderMobileMenu): LayoutNode {
  const header = headerOf(node, menu);
  const entries = menuFor(kinds, purpose);
  const items: HeaderMenuItem[] = entries.length >= 1 && header.items.every(item => stockMenus.has(item.label)) ? entries.map(entry => ({ label: entry.label, children: [] })) : header.items;
  return { ...node, header: { ...header, items, scroll: raw?.header?.scroll ?? "sticky", mobileScroll: raw?.header?.mobileScroll ?? "sticky" } };
}

// The page a recipe makes. By name (`vary` off) it is the recipe's typical page in its first styles
// and first copy. With `vary` the structure, each section's style and its copy are all drawn again.
// An existing header is restyled in place so its brand survives.
export function buildRecipe(recipe: PageRecipe, options: { menu: HeaderMobileMenu; header?: LayoutNode; vary?: boolean; rand?: () => number }): LayoutNode[] {
  const { menu, header, vary = false, rand = Math.random } = options;
  const texts = recipe.copy ? recipeCopy[recipe.copy] : undefined;
  const steps = vary ? drawSteps(recipe, rand) : recipe.steps;
  const kinds = steps.map(step => step.kind);
  return steps.map(step => {
    const set = presetSets[step.kind];
    const known = new Set(set?.presets.map(p => p.key));
    const pool = (step.pick ?? ["default", ...known]).filter(key => key === "default" || known.has(key));
    const key = vary ? draw(pool, rand) : pool[0];
    const node = step.kind === "header" && header ? header : newLayoutNode(step.kind);
    const styled = key && key !== "default" && set ? set.apply(node, key, menu) : node;
    const copies = texts?.[step.kind] ?? (recipe.platform === "web" ? recipeCopy.general[step.kind] : undefined);
    const written = copies?.length ? applyCopy(styled, vary ? draw(copies, rand) : copies[0]) : styled;
    return step.kind === "header" && recipe.platform === "web" ? onePageHeader(written, header, kinds, recipe.copy, menu) : written;
  });
}

// Puts the name of the shop, brand or service where a new page shows a stand-in: the header logo and
// the footer brand line. An empty name leaves the page as it is.
export function applyBrand(nodes: LayoutNode[], name: string, menu: HeaderMobileMenu): LayoutNode[] {
  const brand = name.trim().slice(0, 40);
  if (!brand) return nodes;
  return nodes.map(node => {
    if (node.kind === "header") return { ...node, header: { ...headerOf(node, menu), logoText: brand } };
    if (node.kind !== "footer") return node;
    const footer = withFooterDefaults(node.footer);
    return { ...node, footer: { ...footer, logoText: brand, copyright: footer.copyright.replace(/Brand/g, brand).slice(0, 80) } };
  });
}

// What a page is usually still missing, in the order people add it; the builder offers the first few
// as one-click additions.
const nextKinds: Record<RecipePlatform, LayoutKind[]> = {
  web: ["hero", "cards", "split", "reviews", "cta", "footer"],
  app: ["search", "banners", "iconmenu", "cards", "floating"],
};
export function suggestNext(nodes: LayoutNode[], platform: RecipePlatform, limit = 3): LayoutKind[] {
  const present = new Set(nodes.map(n => n.kind));
  return nextKinds[platform].filter(kind => !present.has(kind)).slice(0, limit);
}
