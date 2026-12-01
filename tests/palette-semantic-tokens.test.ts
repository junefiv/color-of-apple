import { describe, expect, it } from "vitest";
import { DEFAULT_INPUT, generateColorSystem } from "@/lib/color-engine";
import { contrastRatio, derivePaletteTokens, paletteTokensToCssVariables } from "@/lib/palette-semantic-tokens";
import { generatePalette, generatePaletteTokens } from "@/lib/palette";

describe("derivePaletteTokens", () => {
  it("orders border strength from subtle to strong", () => {
    const tokens = derivePaletteTokens("#f15c5c", "balance");
    expect(contrastRatio(tokens.text.primary, tokens.border.subtle)).toBeGreaterThan(
      contrastRatio(tokens.text.primary, tokens.border.strong),
    );
  });

  it("picks readable on-colors for filled surfaces", () => {
    const tokens = derivePaletteTokens("#f15c5c", "balance");
    expect(tokens.core.onPrimary).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(tokens.text.primary, tokens.backgroundAndSurface.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("is applied when a palette is selected in the color system", () => {
    const result = generateColorSystem({ ...DEFAULT_INPUT, hex: "#f15c5c" }, "balance");
    const vars = paletteTokensToCssVariables(result.derived.light);
    expect(vars["--color-primary-subtle"]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(vars["--color-secondary-subtle"]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(vars["--color-secondary-text"]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(vars["--color-series-primary"]).toBe(result.derived.light.core.primary);
    expect(vars["--color-series-secondary"]).toBe(result.derived.light.core.secondary);
    expect(vars["--color-interaction-hover"]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(result.derived.light.core.primary).toBe("#f15c5c");
  });

  it("changes derived tokens when the concept changes but primary stays the same", () => {
    const hex = "#f15c5c";
    // Both keep the picked color as 메인, so primary matches while everything derived differs.
    const soft = generatePaletteTokens(hex, "soft-harmony");
    const neon = generatePaletteTokens(hex, "dark-neon");
    const paper = generatePaletteTokens(hex, "paper-ink");

    expect(generatePalette(hex, "dark-neon").inputRole).toBe("main");
    expect(soft.core.primary).toBe(neon.core.primary);
    expect(soft.system.character).not.toEqual(neon.system.character);
    expect(soft.status.success).not.toBe(neon.status.success);
    expect(soft.core.primarySubtle).not.toBe(paper.core.primarySubtle);
    expect(soft.system.primitives.secondary).not.toEqual(neon.system.primitives.secondary);
    expect(soft.system.analysis.color).toEqual(neon.system.analysis.color);
  });
});
