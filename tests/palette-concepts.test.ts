import { describe, expect, it } from "vitest";
import { contrastRatio, hueDistance, parseToOklch } from "@/lib/color-engine/color-utils";
import {
  DEFAULT_PALETTE_ID,
  PALETTE_CONCEPTS,
  generatePalette,
  generatePaletteTokens,
  resolvePaletteId,
} from "@/lib/palette";

const HEX = "#f15c5c";

describe("palette concepts", () => {
  it("defines Soft Harmony plus six role-based types and migrates legacy IDs", () => {
    expect(PALETTE_CONCEPTS.map(c => c.id)).toEqual(["soft-harmony", "dark-neon", "paper-ink", "color-field", "trio-pop", "tone-on-tone", "neutral-mood"]);
    expect(DEFAULT_PALETTE_ID).toBe("soft-harmony");
    // IDs from the previous engine and older presets still resolve.
    expect(resolvePaletteId("near-harmony")).toBe("soft-harmony");
    expect(resolvePaletteId("tonal")).toBe("tone-on-tone");
    expect(resolvePaletteId("split-contrast")).toBe("color-field");
    expect(resolvePaletteId("triadic")).toBe("trio-pop");
    expect(resolvePaletteId("neutralized")).toBe("neutral-mood");
    expect(resolvePaletteId("generic-gradient")).toBe("soft-harmony");
    expect(resolvePaletteId("pin")).toBe("neutral-mood");
  });

  it("keeps the picked color exactly in the role it takes and produces readable on-colors", () => {
    const slot = { main: "primary", base: "secondary", point: "accent" } as const;
    for (const concept of PALETTE_CONCEPTS) {
      const { tokens, inputRole } = generatePalette(HEX, concept.id);
      expect(tokens.core[slot[inputRole]]).toBe("#f15c5c");
      if (concept.id === "soft-harmony") expect(inputRole).toBe("main");
      expect(tokens.core.onPrimary).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(tokens.text.primary, tokens.backgroundAndSurface.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.interaction.focusRing, tokens.backgroundAndSurface.background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives the same picked color seven different palettes", () => {
    const palettes = PALETTE_CONCEPTS.map(c => generatePaletteTokens(HEX, c.id));
    const trios = new Set(palettes.map(t => [t.core.primary, t.core.secondary, t.core.accent].join()));
    expect(trios.size).toBe(7);
    expect(new Set(palettes.map(t => t.core.accent)).size).toBeGreaterThanOrEqual(5);
  });

  it("keeps Tone on Tone in the picked color's hue family", () => {
    const picked = parseToOklch(HEX);
    const core = generatePaletteTokens(HEX, "tone-on-tone").core;
    for (const hex of [core.primary, core.secondary, core.accent]) expect(hueDistance(parseToOklch(hex).h, picked.h)).toBeLessThanOrEqual(25);
  });

  it("is deterministic and never random", () => {
    const first = generatePalette(HEX, "playful");
    const second = generatePalette(HEX, "playful");
    expect(first).toEqual(second);
  });

  it("keeps light surfaces within off-whites even for saturated brand colors", () => {
    for (const hex of ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#7c3aed", "#000000", "#ffffff"]) {
      for (const concept of PALETTE_CONCEPTS) {
        const { core, backgroundAndSurface } = generatePaletteTokens(hex, concept.id);
        for (const value of [core.surface, ...Object.values(backgroundAndSurface)]) {
          const color = parseToOklch(value);
          expect(color.l).toBeGreaterThanOrEqual(0.945);
          expect(color.c).toBeLessThanOrEqual(0.025);
        }
      }
    }
  });
});
