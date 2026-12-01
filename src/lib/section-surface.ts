// Token roles any builder frame can paint its background with. Surveyed sites alternate a few of
// these per section, so sharing them keeps the page rhythm tied to the live palette.
export type SectionSurface = "surface" | "subtle" | "primary" | "secondary" | "inverse" | "transparent";
export const sectionSurfaces: readonly SectionSurface[] = ["surface", "subtle", "primary", "secondary", "inverse", "transparent"];

// [background, text, muted text, hairline] for each role.
export const surfaceColors: Record<SectionSurface, readonly [string, string, string, string]> = {
  surface: ["var(--color-surface-default,#fff)", "var(--color-text-primary,#303039)", "var(--color-text-secondary,#6b6b78)", "var(--color-border-subtle,#e6e6ee)"],
  subtle: ["var(--color-bg-subtle,#f4f4f6)", "var(--color-text-primary,#303039)", "var(--color-text-secondary,#6b6b78)", "var(--color-border-subtle,#e6e6ee)"],
  primary: ["var(--color-primary-default,#303039)", "var(--color-primary-on,#fff)", "color-mix(in oklab,var(--color-primary-on,#fff) 72%,transparent)", "color-mix(in oklab,var(--color-primary-on,#fff) 18%,transparent)"],
  secondary: ["var(--color-secondary-default,#55556a)", "var(--color-secondary-on,#fff)", "color-mix(in oklab,var(--color-secondary-on,#fff) 72%,transparent)", "color-mix(in oklab,var(--color-secondary-on,#fff) 18%,transparent)"],
  inverse: ["var(--color-surface-inverse,#1d1d22)", "var(--color-text-inverse,#fff)", "color-mix(in oklab,var(--color-text-inverse,#fff) 66%,transparent)", "color-mix(in oklab,var(--color-text-inverse,#fff) 16%,transparent)"],
  transparent: ["transparent", "var(--color-text-inverse,#fff)", "color-mix(in oklab,var(--color-text-inverse,#fff) 78%,transparent)", "color-mix(in oklab,var(--color-text-inverse,#fff) 22%,transparent)"],
};

// An arbitrary accent only keeps its contrast on the light roles.
export const isLightSurface = (surface: SectionSurface) => surface === "surface" || surface === "subtle";

// CSS vars for a frame painted on `surface`, prefixed per component (e.g. --ft-bg). The button
// accent keeps the chosen role on light surfaces and inverts against the background on dark ones.
export function surfaceVars(prefix: string, surface: SectionSurface, accent: "primary" | "secondary" | "accent" = "primary"): Record<string, string> {
  const [bg, fg, muted, line] = surfaceColors[surface];
  const light = isLightSurface(surface);
  return { [`--${prefix}-bg`]: bg, [`--${prefix}-fg`]: fg, [`--${prefix}-muted`]: muted, [`--${prefix}-line`]: line,
    [`--${prefix}-accent`]: light ? `var(--color-${accent}-default)` : fg,
    [`--${prefix}-accent-on`]: light ? `var(--color-${accent}-on,#fff)` : surface === "transparent" ? "var(--color-text-primary,#303039)" : bg,
    [`--${prefix}-tint`]: light ? `color-mix(in oklab,var(--color-${accent}-default) 10%,transparent)` : `color-mix(in oklab,${fg} 10%,transparent)`,
    ...placementVars(surface) };
}

// Role placement after ai_surfer_club (docs/adaptive-color-system.md, "Element mapping"): 바탕 위에
// 베이스를 넓게, 그 위에 메인(제목)과 포인트(작은 표시 · 채운 CTA). Text over a band takes the
// roles themselves, not the band's on-color: a big title on 베이스 is 메인 (--color-base-title
// falls back to the on-color only when 메인 cannot hold 3:1 there). On-colors stay for text inside a
// fill (the CTA label) and for body copy that must read. Shared by every frame, so not prefixed.
export function placementVars(surface: SectionSurface): Record<string, string> {
  const [bg, fg] = surfaceColors[surface];
  const light = isLightSurface(surface), base = surface === "secondary", media = surface === "transparent";
  return {
    // Section headings: body ink on the neutral page, 메인 on a 베이스 band.
    "--sc-title": base ? `var(--color-base-title,${fg})` : fg,
    // Page titles (h1): 메인 made readable on the neutral page, 메인 on 베이스.
    "--sc-page-title": light ? `var(--color-title,${fg})` : base ? `var(--color-base-title,${fg})` : fg,
    // Small marks (eyebrows, tags, badges): 포인트 on the neutral page; on a band, the band's title color.
    "--sc-mark": light ? "var(--color-accent-text,var(--color-primary-default))" : base ? `var(--color-base-title,${fg})` : fg,
    // Emphasized words and phrases (**bold** in the document, the hero's key phrase): 포인트.
    "--sc-em": light ? "var(--color-accent-text,var(--color-accent-default))" : base ? `var(--color-base-em,var(--color-accent-default))` : "var(--color-accent-default)",
    "--sc-mark-bg": light ? "var(--color-accent-subtle,color-mix(in oklab,var(--color-accent-default) 14%,transparent))" : `color-mix(in oklab,${fg} 14%,transparent)`,
    // The screen's one filled CTA: 포인트 with its own readable label (메인 when the label cannot read on 포인트).
    "--sc-cta": media ? fg : "var(--color-cta-default,var(--color-primary-default))",
    "--sc-cta-on": media ? "var(--color-text-primary,#303039)" : "var(--color-cta-on,var(--color-primary-on,#fff))",
    "--sc-bg": bg,
  };
}
