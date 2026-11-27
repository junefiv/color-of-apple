import { describe, expect, it } from "vitest";
import { isOverlayBlock } from "../src/lib/blocks";
import { presetSets } from "../src/lib/layout-presets";
import { isComponentKind, kindNames, newLayoutNode, validLayoutDocument, type LayoutDocument } from "../src/lib/page-layout";
import { applyBrand, autoRecipe, buildRecipe, pageRecipes, pickRecipe, recipesFor, recipeSections, suggestNext } from "../src/lib/page-recipes";

const doc = (nodes: LayoutDocument["nodes"]): LayoutDocument => ({ version: 1, menu: "overlay", nodes });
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
