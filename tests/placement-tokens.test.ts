import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/color-engine/color-utils";
import { PALETTE_CONCEPTS, generatePalette } from "@/lib/palette";
import { placementCssVariables } from "@/lib/palette/css-vars";

// ai_surfer_club's placement: the filled CTA is 포인트, big type on a 베이스 band is 메인.
describe("placement tokens", () => {
  it("fills the CTA with 포인트 when its text is readable, otherwise with 메인", () => {
    for (const hex of ["#2c99d6", "#ff2da8", "#1558c9", "#046a38", "#f4d9a0", "#111111"]) for (const c of PALETTE_CONCEPTS) {
      const t = generatePalette(hex, c.id).tokens, v = placementCssVariables(t);
      expect([t.core.accent, t.core.primary]).toContain(v["--color-cta-default"]);
      if (v["--color-cta-default"] === t.core.accent) expect(contrastRatio(v["--color-cta-on"], v["--color-cta-default"])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("uses 메인 for big type on 베이스 only where it holds 3:1", () => {
    for (const hex of ["#2c99d6", "#ff2da8", "#f4d9a0"]) for (const c of PALETTE_CONCEPTS) {
      const t = generatePalette(hex, c.id).tokens, title = placementCssVariables(t)["--color-base-title"];
      if (title === t.core.primary) expect(contrastRatio(title, t.core.secondary)).toBeGreaterThanOrEqual(3);
      else expect(title).toBe(t.core.onSecondary);
    }
  });

  it("puts page titles in 메인, readable on the page", () => {
    const t = generatePalette("#2c99d6", "dark-neon").tokens;
    const title = placementCssVariables(t)["--color-title"];
    expect(contrastRatio(title, t.backgroundAndSurface.background)).toBeGreaterThanOrEqual(4.5);
  });
});
