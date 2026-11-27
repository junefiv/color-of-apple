import type { HeaderMobileMenu } from "./header-config";
import { withFooterDefaults } from "./footer-config";
import { headerOf, presetSets } from "./layout-presets";
import { kindNames, newLayoutNode, type LayoutKind, type LayoutNode } from "./page-layout";

// Ready-made page compositions for people who do not want to pick sections one by one: the builder
// offers them when a page is new, and "fill it for me" picks one at random.
// `pick` lists the styles a section may take; the first is what the recipe uses when picked by name,
// and "default" stands for the component as it comes. Without `pick`, any of its styles may be drawn.
export type RecipeStep = { kind: LayoutKind; pick?: string[] };
export type RecipePlatform = "web" | "app";
export type PageRecipe = { key: string; name: string; note: string; platform: RecipePlatform; steps: RecipeStep[] };

const s = (kind: LayoutKind, ...pick: string[]): RecipeStep => (pick.length ? { kind, pick } : { kind });

export const pageRecipes: PageRecipe[] = [
  { key: "shop", name: "가게 소개", note: "동네 가게 · 매장을 알리는 페이지", platform: "web", steps: [
    s("header", "minimal", "center", "default"), s("hero", "default", "split", "brand"), s("split", "zigzag", "left", "boxed"),
    s("gallery", "grid", "masonry", "wide"), s("reviews", "grid", "quote", "slider"), s("location", "left", "top"), s("footer", "info", "minimal", "brand")] },
  { key: "promo", name: "프로모션 랜딩", note: "할인 · 이벤트를 알리는 한 장", platform: "web", steps: [
    s("header", "minimal", "commerce", "default"), s("hero", "brand", "band", "default", "split"), s("promo", "split", "card", "strip"),
    s("cards", "grid", "overlay", "list"), s("reviews", "slider", "grid"), s("cta", "countdown", "band", "boxed"), s("footer", "minimal", "info")] },
  { key: "service", name: "서비스 소개", note: "앱 · SaaS · 사이드 프로젝트", platform: "web", steps: [
    s("header", "minimal", "center", "default"), s("hero", "split", "text", "default"), s("logos", "plain", "box", "line"), s("cards", "features", "grid", "stats"),
    s("steps", "row", "cards"), s("pricing"), s("faq", "split", "cards", "numbered"), s("cta", "boxed", "band", "split"), s("footer", "columns", "minimal", "newsletter")] },
  { key: "company", name: "회사 소개", note: "회사 · 팀 · 오시는 길", platform: "web", steps: [
    s("header", "corporate", "minimal", "default"), s("hero", "default", "notice", "split"), s("about", "values", "greeting"), s("stats"),
    s("split", "left", "zigzag", "bigphoto"), s("team"), s("location", "left", "top"), s("footer", "columns", "info")] },
  { key: "portfolio", name: "포트폴리오", note: "작업물 · 후기 · 문의", platform: "web", steps: [
    s("header", "center", "minimal", "default"), s("hero", "text", "split", "default"), s("gallery", "masonry", "wide", "grid"), s("cards", "stagger", "overlay"),
    s("reviews", "quote", "grid"), s("form", "split", "card", "underline"), s("footer", "minimal", "poster")] },
  { key: "store", name: "쇼핑몰 홈", note: "상품 · 이벤트 · 구독", platform: "web", steps: [
    s("header", "commerce", "minimal", "default"), s("hero", "band", "brand", "default"), s("productlist", "shop", "minimal", "cart"), s("promo", "strip", "card"),
    s("reviews", "grid", "slider"), s("newsletter", "inline", "center", "card"), s("footer", "columns", "info")] },

  { key: "app-home", name: "홈 화면", note: "검색 · 배너 · 바로가기 · 추천", platform: "app", steps: [
    s("header", "default"), s("search", "pill", "box"), s("banners", "peek", "strip", "square"), s("iconmenu", "grid", "circle", "scroll"),
    s("cards", "slider", "list", "grid"), s("floating", "tabbar")] },
  { key: "app-shop", name: "쇼핑 홈", note: "검색 · 이벤트 · 상품 · 쿠폰", platform: "app", steps: [
    s("header", "default"), s("search", "pill", "box"), s("banners", "strip", "peek"), s("productlist", "shop", "minimal", "cart"), s("coupons"), s("floating", "tabbar")] },
  { key: "app-booking", name: "예약 화면", note: "날짜 선택 · 후기 · 위치", platform: "app", steps: [
    s("header", "default"), s("banners", "square", "peek"), s("booking", "stack", "split"), s("reviews", "slider", "grid"), s("location", "top"), s("floating", "tabbar")] },
  { key: "app-my", name: "마이페이지", note: "프로필 · 알림 · 설정", platform: "app", steps: [
    s("appbar", "large", "center", "brand"), s("mypage"), s("notices"), s("floating", "tabbar")] },
  { key: "app-start", name: "시작 화면", note: "첫 실행 안내 · 로그인", platform: "app", steps: [s("onboarding"), s("auth")] },
];

export const recipesFor = (platform: RecipePlatform) => pageRecipes.filter(r => r.platform === platform);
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

// The page a recipe makes. `vary` draws each section's style at random; otherwise the recipe's own
// first choice is used. An existing header is restyled in place so its brand and menu survive.
export function buildRecipe(recipe: PageRecipe, options: { menu: HeaderMobileMenu; header?: LayoutNode; vary?: boolean; rand?: () => number }): LayoutNode[] {
  const { menu, header, vary = false, rand = Math.random } = options;
  return recipe.steps.map(step => {
    const set = presetSets[step.kind];
    const known = new Set(set?.presets.map(p => p.key));
    const pool = (step.pick ?? ["default", ...known]).filter(key => key === "default" || known.has(key));
    const key = vary ? draw(pool, rand) : pool[0];
    const node = step.kind === "header" && header ? header : newLayoutNode(step.kind);
    return key && key !== "default" && set ? set.apply(node, key, menu) : node;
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
