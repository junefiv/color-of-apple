import { describe, expect, it } from "vitest";
import { contrastRatio, hueDistance, parseToOklch } from "@/lib/color-engine/color-utils";
import { generateSurferPalette, SURFER_TYPE_IDS, type SurferRole } from "@/lib/palette/surfer";
import { getOnColor } from "@/lib/palette/on-color";

// Each case is one of the source combinations: given one of its colors in its role, the type
// rebuilds the other two by the rule that combination follows.
const lch = (hex: string) => parseToOklch(hex);
const ROLES: SurferRole[] = ["base", "main", "point"];

describe("role-based palette types", () => {
  it("Dark Neon: near-black base and a neon point 110–160° from a vivid main", () => {
    const p = generateSurferPalette("#ff2da8", "dark-neon");
    expect(p.inputRole).toBe("main");
    expect(lch(p.base).l).toBeLessThan(0.2);
    expect(hueDistance(lch(p.point).h, lch(p.main).h)).toBeGreaterThanOrEqual(105);
    expect(hueDistance(lch(p.point).h, lch(p.main).h)).toBeLessThanOrEqual(165);
    expect(lch(p.point).c).toBeGreaterThan(0.15);
  });

  it("Paper Ink: pale paper, the picked deep main, and a warm signal point", () => {
    const p = generateSurferPalette("#046a38", "paper-ink");
    expect(p.inputRole).toBe("main");
    expect(lch(p.base).l).toBeGreaterThan(0.9);
    expect(lch(p.base).c).toBeLessThan(0.04);
    const h = lch(p.point).h;
    expect(h >= 18 && h <= 96).toBe(true);
  });

  it("Color Field: a color field, near-black type, and a point from its complement side", () => {
    const p = generateSurferPalette("#2c99d6", "color-field");
    expect(p.inputRole).toBe("base");
    // Near-black, not white: 메인 also fills buttons and links on a light page.
    expect(lch(p.main).l).toBeLessThan(0.25);
    expect(hueDistance(lch(p.point).h, lch(p.base).h)).toBeGreaterThanOrEqual(140);
    expect(generateSurferPalette("#fff21a", "color-field").inputRole).toBe("base");
  });

  it("Trio Pop: three chromatic colors and the point in the hue gap", () => {
    const p = generateSurferPalette("#d4ff3f", "trio-pop", "main");
    for (const role of ROLES) expect(lch(p[role]).c).toBeGreaterThan(0.05);
    const point = lch(p.point).h;
    expect(Math.min(hueDistance(point, lch(p.base).h), hueDistance(point, lch(p.main).h))).toBeGreaterThan(30);
  });

  it("Tone on Tone: one hue family, flipped for a light page (light base, dark main, mid point)", () => {
    const p = generateSurferPalette("#c8792c", "tone-on-tone");
    expect(p.inputRole).toBe("point");
    for (const role of ROLES) expect(hueDistance(lch(p[role]).h, lch("#c8792c").h)).toBeLessThanOrEqual(25);
    expect(lch(p.base).l).toBeGreaterThan(lch(p.point).l);
    expect(lch(p.main).l).toBeLessThan(lch(p.point).l);
    // The source's dark mocha wall becomes the main and its champagne title the base.
    expect(generateSurferPalette("#5b4632", "tone-on-tone").inputRole).toBe("main");
    expect(generateSurferPalette("#f4d9a0", "tone-on-tone").inputRole).toBe("base");
  });

  it("Neutral Mood: a quiet neutral base, a dark neutral main and one deep point", () => {
    const p = generateSurferPalette("#a5a79b", "neutral-mood");
    expect(p.inputRole).toBe("base");
    expect(lch(p.main).l).toBeLessThan(0.4);
    expect(lch(p.main).c).toBeLessThan(0.05);
    expect(lch(p.point).l).toBeLessThan(0.5);
    expect(lch(p.point).c).toBeGreaterThan(0.07);
  });

  it("keeps a generated 메인 visible on the light page and never puts a near-white pick there", () => {
    for (const hex of ["#2c99d6", "#f4d9a0", "#111111", "#f5f0e6", "#87c5a9"]) for (const type of SURFER_TYPE_IDS) {
      const p = generateSurferPalette(hex, type);
      if (p.inputRole !== "main") expect(contrastRatio(p.main, "#fafafa"), `${type} main for ${hex}`).toBeGreaterThanOrEqual(3);
    }
    for (const type of SURFER_TYPE_IDS) expect(generateSurferPalette("#f5f0e6", type).inputRole).toBe("base");
  });

  it("puts the picked color in different roles depending on what it is", () => {
    expect(generateSurferPalette("#111111", "dark-neon").inputRole).toBe("base");
    expect(generateSurferPalette("#171717", "color-field").inputRole).toBe("main");
    expect(generateSurferPalette("#e34222", "paper-ink").inputRole).toBe("point");
    expect(generateSurferPalette("#ff5a0a", "trio-pop").inputRole).toBe("point");
  });

  it("keeps the picked color exact in any forced role", () => {
    for (const type of SURFER_TYPE_IDS) for (const role of ROLES) {
      const p = generateSurferPalette("#3A0F34", type, role);
      expect(p.inputRole).toBe(role);
      expect(p[role]).toBe("#3a0f34");
    }
  });

  it("makes every generated role carry readable text, also in hover and pressed shades", () => {
    for (const hex of ["#2c99d6", "#1558c9", "#046a38", "#f4d9a0", "#6b4eff", "#111111", "#f5f0e6", "#87c5a9"]) for (const type of SURFER_TYPE_IDS) {
      const p = generateSurferPalette(hex, type);
      for (const role of ROLES) {
        if (role === p.inputRole) continue;
        expect(contrastRatio(getOnColor(p[role]), p[role]), `${type} ${role} for ${hex}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("is deterministic", () => {
    expect(generateSurferPalette("#6b4eff", "trio-pop")).toEqual(generateSurferPalette("#6b4eff", "trio-pop"));
  });
});
