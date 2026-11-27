import { describe, expect, it } from "vitest";
import { isOverlayBlock } from "../src/lib/blocks";
import { presetSets } from "../src/lib/layout-presets";
import { isComponentKind, kindNames, newLayoutNode, validLayoutDocument, type LayoutDocument } from "../src/lib/page-layout";
import { defaultHeader, headerItems, withHeaderDefaults } from "../src/lib/header-config";
import { menuNames, recipeCopy } from "../src/lib/page-recipe-copy";
import { applyBrand, autoRecipe, buildRecipe, drawSteps, menuFor, pageRecipes, pickRecipe, recipesFor, recipeSections, suggestNext } from "../src/lib/page-recipes";

const doc = (nodes: LayoutDocument["nodes"]): LayoutDocument => ({ version: 1, menu: "overlay", nodes });
const webRecipes = pageRecipes.filter(r => r.platform === "web");
// A repeatable stand-in for Math.random.
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

describe("page recipes", () => {
  it("offers recipes for both platforms, each a real page of known sections", () => {
    expect(recipesFor("web").length).toBeGreaterThanOrEqual(5);
    expect(recipesFor("app").length).toBeGreaterThanOrEqual(4);
    expect(new Set(pageRecipes.map(r => r.key)).size).toBe(pageRecipes.length);
    for (const recipe of pageRecipes) {
      expect(recipe.steps.length, recipe.key).toBeGreaterThanOrEqual(2);
      for (const step of recipe.steps) {
        expect(kindNames[step.kind], `${recipe.key}: ${step.kind}`).toBeTruthy();
        // Recipes fill the page itself: no empty layouts and nothing that covers the screen.
        expect(isComponentKind(step.kind) && !isOverlayBlock(step.kind), `${recipe.key}: ${step.kind}`).toBe(true);
      }
      expect(recipeSections(recipe)).toHaveLength(recipe.steps.length);
    }
  });

  it("only names styles its components really have", () => {
    for (const recipe of pageRecipes) for (const step of recipe.steps) for (const key of step.pick ?? []) {
      if (key === "default") continue;
      expect(presetSets[step.kind]?.presets.some(p => p.key === key), `${recipe.key}: ${step.kind}.${key}`).toBe(true);
    }
  });

  it("builds a valid document for every recipe, by name and with drawn styles", () => {
    for (const recipe of pageRecipes) {
      const plain = buildRecipe(recipe, { menu: "overlay" });
      expect(plain.map(n => n.kind)).toEqual(recipe.steps.map(step => step.kind));
      expect(validLayoutDocument(doc(plain)), recipe.key).toBe(true);
      for (let seed = 1; seed <= 12; seed++) {
        expect(validLayoutDocument(doc(buildRecipe(recipe, { menu: "overlay", vary: true, rand: seeded(seed) }))), `${recipe.key} #${seed}`).toBe(true);
      }
    }
  });

  it("gives the same page for the same draws and different ones across draws", () => {
    const recipe = pageRecipes[0];
    const strip = (nodes: LayoutDocument["nodes"]) => JSON.stringify(nodes.map(n => ({ ...n, id: "" })));
    expect(strip(buildRecipe(recipe, { menu: "overlay", vary: true, rand: seeded(7) }))).toBe(strip(buildRecipe(recipe, { menu: "overlay", vary: true, rand: seeded(7) })));
    const takes = new Set(Array.from({ length: 12 }, (_, i) => strip(buildRecipe(recipe, { menu: "overlay", vary: true, rand: seeded(i + 1) }))));
    expect(takes.size).toBeGreaterThan(3);
  });

  it("keeps the page's own header, restyled, so its brand and menu survive", () => {
    const header = newLayoutNode("header");
    header.header = { ...header.header!, logoText: "순자네 꽃집" };
    const built = buildRecipe(pageRecipes.find(r => r.key === "shop")!, { menu: "overlay", header });
    expect(built[0].id).toBe(header.id);
    expect(built[0].header?.logoText).toBe("순자네 꽃집");
  });

  it("puts a given name on the header and footer and leaves the page alone without one", () => {
    const built = buildRecipe(pageRecipes.find(r => r.key === "shop")!, { menu: "overlay" });
    expect(applyBrand(built, "   ", "overlay")).toBe(built);
    const named = applyBrand(built, "  순자네 꽃집 ", "overlay");
    expect(named.find(n => n.kind === "header")?.header?.logoText).toBe("순자네 꽃집");
    expect(named.find(n => n.kind === "footer")?.footer?.logoText).toBe("순자네 꽃집");
    expect(named.find(n => n.kind === "footer")?.footer?.copyright).toContain("순자네 꽃집");
    expect(validLayoutDocument(doc(applyBrand(built, "가".repeat(60), "overlay")))).toBe(true);
  });

  it("redraws the structure of a named recipe on every take while keeping the frame of a normal page", () => {
    for (const recipe of webRecipes) {
      const orders = new Set<string>();
      for (let seed = 1; seed <= 80; seed++) {
        const kinds = drawSteps(recipe, seeded(seed)).map(step => step.kind);
        expect(kinds[0], recipe.key).toBe("header");
        expect(kinds[1], recipe.key).toBe("hero");
        expect(kinds.at(-1), recipe.key).toBe("footer");
        expect(kinds.length, `${recipe.key}: ${kinds.join()}`).toBeGreaterThanOrEqual(recipe.min ?? 0);
        expect(new Set(kinds).size).toBe(kinds.length);
        orders.add(kinds.join());
      }
      expect(orders.size, recipe.key).toBeGreaterThan(8);
    }
    // A shop page always says where the shop is.
    for (let seed = 1; seed <= 40; seed++) expect(drawSteps(pageRecipes.find(r => r.key === "shop")!, seeded(seed)).some(step => step.kind === "location")).toBe(true);
  });

  it("writes copy for the recipe's purpose and draws other words on later takes", () => {
    const shop = pageRecipes.find(r => r.key === "shop")!;
    const first = buildRecipe(shop, { menu: "overlay" });
    expect(first.find(n => n.kind === "hero")?.hero?.title).toBe("매일 정성껏 준비하는 우리 가게");
    expect(first.find(n => n.kind === "header")?.header?.items.map(item => item.label)).toEqual(["가게 소개", "둘러보기", "후기", "오시는 길"]);
    const rows = first.find(n => n.kind === "split")?.block?.rows as { title: string }[];
    expect(rows.map(row => row.title)).not.toContain("기술로 만드는 차이");
    const titles = new Set(Array.from({ length: 40 }, (_, i) => buildRecipe(shop, { menu: "overlay", vary: true, rand: seeded(i + 1) }).find(n => n.kind === "hero")?.hero?.title));
    expect(titles.size).toBeGreaterThan(2);
  });

  it("builds the menu of a web page from the sections that are really on it, on every take", () => {
    const named = (purpose: string, kind: string) => menuNames[purpose]?.[kind as "hero"] ?? menuNames.general[kind as "hero"];
    for (const recipe of [...webRecipes, autoRecipe("web", seeded(3))]) for (let seed = 0; seed <= 60; seed++) {
      const source = recipe.key === "auto" ? autoRecipe("web", seeded(seed + 1)) : recipe;
      const page = buildRecipe(source, { menu: "overlay", vary: seed > 0, rand: seeded(seed) });
      const header = page.find(n => n.kind === "header")!.header!;
      const onPage = new Set(page.map(n => named(source.copy ?? "general", n.kind)).filter(Boolean));
      expect(header.items.length, `${recipe.key} #${seed}`).toBeGreaterThanOrEqual(1);
      expect(header.items.length).toBeLessThanOrEqual(5);
      for (const item of header.items) {
        expect(onPage.has(item.label), `${recipe.key} #${seed}: ${item.label} has no section among ${page.map(n => n.kind).join()}`).toBe(true);
        expect(item.children).toEqual([]);
      }
      expect(new Set(header.items.map(item => item.label)).size).toBe(header.items.length);
    }
    // Page order, no duplicates, and a long page keeps its closing entry.
    expect(menuFor(["header", "hero", "split", "gallery", "cards", "steps", "reviews", "faq", "location", "footer"], "shop").map(entry => entry.label)).toEqual(["가게 소개", "둘러보기", "상품", "주문 방법", "오시는 길"]);
    expect(menuFor(["cards", "productlist"], "promo").map(entry => entry.label)).toEqual(["상품"]);
  });

  it("keeps a new header on top while scrolling, leaves saved ones as they were, and fills as a one-page site", () => {
    expect(defaultHeader()).toMatchObject({ scroll: "sticky", mobileScroll: "sticky" });
    expect(newLayoutNode("header").header).toMatchObject({ scroll: "sticky", mobileScroll: "sticky" });
    // A header saved before the setting existed keeps scrolling with the page, and stays valid.
    const saved = defaultHeader();
    delete saved.scroll; delete saved.mobileScroll;
    expect(withHeaderDefaults(saved)).toMatchObject({ scroll: "flow", mobileScroll: "flow" });
    const old = { ...newLayoutNode("header"), header: saved };
    expect(validLayoutDocument(doc([old]))).toBe(true);
    // Filling a page turns that header into a one-page header, but respects a choice already made.
    const shop = pageRecipes.find(r => r.key === "shop")!;
    expect(buildRecipe(shop, { menu: "overlay", header: old })[0].header).toMatchObject({ scroll: "sticky", mobileScroll: "sticky" });
    const chosen = { ...old, header: { ...saved, scroll: "flow" as const, mobileScroll: "sticky" as const } };
    expect(buildRecipe(shop, { menu: "overlay", header: chosen, vary: true, rand: seeded(5) })[0].header).toMatchObject({ scroll: "flow", mobileScroll: "sticky" });
    expect(headerItems.length).toBeGreaterThan(0);
  });

  it("never draws a contact form, which a published page could not send", () => {
    for (const recipe of webRecipes) for (let seed = 1; seed <= 60; seed++) expect(drawSteps(recipe, seeded(seed)).some(step => step.kind === "form"), recipe.key).toBe(false);
    for (let seed = 1; seed <= 120; seed++) expect(autoRecipe("web", seeded(seed)).steps.some(step => step.kind === "form")).toBe(false);
  });

  it("introduces products and points to where they are sold, since a one-page site cannot take orders", () => {
    const store = pageRecipes.find(r => r.key === "store")!;
    expect(store.hidden).toBe(true);
    for (let seed = 1; seed <= 80; seed++) {
      const kinds = drawSteps(store, seeded(seed)).map(step => step.kind);
      expect(kinds).toContain("cards");
      expect(kinds.at(-2)).toBe("cta");
      for (const selling of ["productlist", "cart", "coupons", "buybar", "newsletter"]) expect(kinds).not.toContain(selling);
    }
    const page = buildRecipe(store, { menu: "overlay" });
    expect(page.find(n => n.kind === "cta")?.cta?.primary).toBe("구매하러 가기");
    expect(page[0].header?.items.at(-1)?.label).toBe("구매처");
  });

  it("lists six purposes for a web page, with place-type choices that lead to recipes of their own", () => {
    expect(recipesFor("web").map(r => r.name)).toEqual(["소개 페이지", "상품 · 서비스 소개", "메뉴 · 가격 안내", "프로모션 랜딩", "행사 · 모집 안내", "포트폴리오"]);
    const tones = recipesFor("web").flatMap(r => r.tones ?? []);
    expect(tones.map(tone => tone.label)).toEqual(["가게", "회사", "개인 · 팀", "상품", "서비스 · 앱"]);
    for (const tone of tones) {
      const target = pageRecipes.find(r => r.key === tone.recipe);
      expect(target?.hidden, tone.recipe).toBe(true);
      expect(target?.platform).toBe("web");
    }
    // Everything hidden is reachable, and every purpose has copy of its own.
    expect(pageRecipes.filter(r => r.hidden).map(r => r.key).sort()).toEqual(tones.map(tone => tone.recipe).sort());
    for (const recipe of webRecipes) expect(recipeCopy[recipe.copy!]?.hero?.length, recipe.key).toBeGreaterThan(1);
  });

  it("never leaves a filled web page with a stock English heading", () => {
    for (const recipe of [...webRecipes, autoRecipe("web", seeded(9))]) for (let seed = 1; seed <= 40; seed++) {
      const source = recipe.key === "auto" ? autoRecipe("web", seeded(seed)) : recipe;
      for (const node of buildRecipe(source, { menu: "overlay", vary: true, rand: seeded(seed) })) {
        const eyebrow = (node.block?.eyebrow ?? node.hero?.eyebrow ?? node.cards?.eyebrow ?? node.cta?.eyebrow ?? "") as string;
        expect(/^[A-Z][A-Z ]+$/.test(eyebrow), `${source.key} #${seed}: ${node.kind} says ${eyebrow}`).toBe(false);
      }
    }
  });

  it("varies the order of the body but never the frame, and moves a section one place at most", () => {
    const intro = pageRecipes.find(r => r.key === "intro")!;
    const slotOf = (kind: string) => intro.slots!.findIndex(slot => slot.of.some(step => step.kind === kind));
    let swapped = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const kinds = drawSteps(intro, seeded(seed)).map(step => step.kind);
      expect(kinds.slice(0, 2)).toEqual(["header", "hero"]);
      expect(kinds.at(-1)).toBe("footer");
      expect(["location", "cta", "faq", "reviews", "logos", "cards", "steps", "team", "gallery", "stats", "split", "about"]).toContain(kinds.at(-2));
      if (kinds.some((kind, i) => i > 0 && slotOf(kind) < slotOf(kinds[i - 1]))) swapped++;
    }
    expect(swapped).toBeGreaterThan(30);
    expect(swapped).toBeLessThan(190);
  });

  it("leaves a menu the person renamed alone", () => {
    const header = newLayoutNode("header");
    header.header = { ...header.header!, items: header.header!.items.map((item, i) => (i ? item : { ...item, label: "꽃다발" })) };
    const built = buildRecipe(pageRecipes.find(r => r.key === "shop")!, { menu: "overlay", header });
    expect(built[0].header?.items[0].label).toBe("꽃다발");
    expect(built[0].header?.items[1].label).toBe(header.header!.items[1].label);
  });

  it("only writes copy onto settings the component has, for every set and every style", () => {
    for (const [purpose, set] of Object.entries(recipeCopy)) for (const [kind, copies] of Object.entries(set)) for (const copy of copies) {
      const node = newLayoutNode(kind as "hero");
      const config = (node.block ?? node[kind as "hero"]) as unknown as Record<string, unknown>;
      for (const key of Object.keys(copy)) expect(key in config, `${purpose}.${kind}.${key}`).toBe(true);
    }
  });

  it("auto-completes a natural page for every draw: framed, long enough, no section twice, always valid", () => {
    const orders = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const web = autoRecipe("web", seeded(seed));
      const kinds = web.steps.map(step => step.kind);
      expect(kinds[0]).toBe("header");
      expect(kinds[1]).toBe("hero");
      expect(kinds.at(-1)).toBe("footer");
      expect(kinds.length, kinds.join()).toBeGreaterThanOrEqual(6);
      expect(kinds.length).toBeLessThanOrEqual(11);
      expect(kinds.length, kinds.join()).toBeGreaterThanOrEqual(7);
      expect(new Set(kinds).size).toBe(kinds.length);
      expect(kinds.every(kind => isComponentKind(kind) && !isOverlayBlock(kind))).toBe(true);
      expect(validLayoutDocument(doc(buildRecipe(web, { menu: "overlay", vary: true, rand: seeded(seed + 1000) })))).toBe(true);
      orders.add(kinds.join());
      const app = autoRecipe("app", seeded(seed)).steps.map(step => step.kind);
      expect(["header", "appbar"]).toContain(app[0]);
      expect(app.at(-1)).toBe("floating");
      expect(app.length).toBeGreaterThanOrEqual(4);
      expect(new Set(app).size).toBe(app.length);
      expect(validLayoutDocument(doc(buildRecipe(autoRecipe("app", seeded(seed)), { menu: "overlay", vary: true, rand: seeded(seed + 1000) })))).toBe(true);
    }
    // Far more structures than the named recipes, before styles are even drawn.
    expect(orders.size).toBeGreaterThan(60);
  });

  it("only names auto-complete styles its components really have", () => {
    for (let seed = 1; seed <= 300; seed++) for (const platform of ["web", "app"] as const) for (const step of autoRecipe(platform, seeded(seed)).steps) for (const key of step.pick ?? []) {
      if (key !== "default") expect(presetSets[step.kind]?.presets.some(p => p.key === key), `${step.kind}.${key}`).toBe(true);
    }
  });

  it("draws a recipe for the platform and avoids the one just shown", () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(pickRecipe("app", seeded(seed)).platform).toBe("app");
      expect(pickRecipe("web", seeded(seed), "shop").key).not.toBe("shop");
    }
  });

  it("suggests what the page still lacks, in order, and stops when nothing is missing", () => {
    expect(suggestNext([newLayoutNode("header")], "web")).toEqual(["hero", "cards", "split"]);
    expect(suggestNext([newLayoutNode("header"), newLayoutNode("hero"), newLayoutNode("cards")], "web")).toEqual(["split", "reviews", "cta"]);
    expect(suggestNext([newLayoutNode("header")], "app", 2)).toEqual(["search", "banners"]);
    const full = ["hero", "cards", "split", "reviews", "cta", "footer"].map(kind => newLayoutNode(kind as "hero"));
    expect(suggestNext(full, "web")).toEqual([]);
  });
});
