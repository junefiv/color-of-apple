import { clamp, contrastRatio, hueDistance, parseToOklch, rotateHue, toHex } from "@/lib/color-engine/color-utils";
import type { OklchColor } from "@/lib/color-engine/types";
import { colorAt, fitCandidate } from "./adaptive";
import { getOnColor } from "./on-color";

// Six role-based palette types taken from how 15 published color combinations are built (see
// docs/adaptive-color-system.md "Role-based types"). Every combination has three roles:
//   base  (베이스) — the color laid over the widest areas: hero, section bands, cards
//   main  (메인)   — big type, titles, the subject
//   point (포인트) — the smallest area and usually the most saturated color: CTA, short phrases, small objects
// The color the person picked is not forced into one role. Each type tries it as base, main and
// point, keeps the role it fits best, and derives the other two from it.

export type SurferRole = "base" | "main" | "point";
export const SURFER_TYPE_IDS = ["dark-neon", "paper-ink", "color-field", "trio-pop", "tone-on-tone", "neutral-mood"] as const;
export type SurferTypeId = typeof SURFER_TYPE_IDS[number];
export const isSurferType = (id: string): id is SurferTypeId => (SURFER_TYPE_IDS as readonly string[]).includes(id);

export type SurferPalette = {
  type: SurferTypeId;
  /** The role the picked color took in this palette. */
  inputRole: SurferRole;
  /** How well the picked color suits each role in this type, 0–1. */
  fits: Record<SurferRole, number>;
  base: string; main: string; point: string;
};

type Roles = { base: OklchColor; main: OklchColor; point: OklchColor };
type Derive = (u: OklchColor) => Roles;
/** `prefer` breaks ties (and decides when nothing fits): the role this type most wants the picked color in comes first. */
type TypeSpec = { prefer: SurferRole[]; fit: Record<SurferRole, (u: OklchColor) => number>; derive: Record<SurferRole, Derive> };

const ramp = (x: number, lo: number, hi: number) => clamp((x - lo) / (hi - lo), 0, 1);
const within = (x: number, lo: number, hi: number, soft = 0.06) => ramp(x, lo - soft, lo) * (1 - ramp(x, hi, hi + soft));
const gaussian = (value: number, target: number, sigma: number) => Math.exp(-((value - target) ** 2) / (2 * sigma ** 2));
/** Hue distance landing inside [lo, hi] scores 1 and falls off over `soft` degrees outside it. */
const band = (d: number, lo: number, hi: number, soft = 15) => within(d, lo, hi, soft);
/** The most saturated in-gamut color at this lightness and hue. */
const vivid = (l: number, h: number, cap = 0.32) => fitCandidate(colorAt(l, cap, h));
const tone = (l: number, c: number, h: number) => fitCandidate(colorAt(l, c, h));
const hasHue = (c: OklchColor) => c.c >= 0.02;
const hueOr = (c: OklchColor, fallback: number) => hasHue(c) ? c.h : fallback;
const POINT_CHROMA_CAP = 0.22;
const POINT_LIGHTNESS = [0.3, 0.46, 0.58, 0.64, 0.7, 0.78, 0.86, 0.92];
// Point colors in the source set cluster on two signal hues: red–orange (26–40°) and acid lime (116–122°); hot pink (355°) follows.
const SIGNAL_HUES = [32, 120, 355];
const signal = (h: number) => Math.max(...SIGNAL_HUES.map(s => gaussian(hueDistance(h, s), 0, 16)));

/** Searches the wheel for the point: the structural hue rule decides, the signal hues and full chroma break ties, and it has to stand out on the base. */
function pickPoint(structure: (h: number) => number, base: OklchColor, lightness = POINT_LIGHTNESS, minChroma = 0.12): OklchColor {
  const baseHex = toHex(base);
  let best: { color: OklchColor; score: number } | undefined;
  for (let h = 0; h < 360; h += 3) {
    const s = structure(h);
    if (s < 0.05) continue;
    for (const l of lightness) {
      // Capped below the gamut edge: the source points peak near C .22, and the edge itself reads as raw RGB.
      const color = vivid(l, h, POINT_CHROMA_CAP);
      if (color.c < minChroma) continue;
      const contrast = ramp(contrastRatio(toHex(color), baseHex), 1.6, 3.2);
      const score = s * 0.5 + signal(h) * 0.2 + ramp(color.c, 0.1, 0.24) * 0.2 + contrast * 0.1;
      if (!best || score > best.score) best = { color, score };
    }
  }
  return best?.color ?? vivid(0.64, rotateHue(hueOr(base, 0), 180));
}
/** Of two hues, the one whose deepest usable chroma at `l` is higher. */
const richerHue = (a: number, b: number, l: number) => vivid(l, a).c >= vivid(l, b).c ? a : b;

const darkBase = (tint: OklchColor) => tone(0.15, hasHue(tint) ? Math.min(0.03, tint.c * 0.12) : 0, hueOr(tint, 0));
const paperBase = (main: OklchColor) => {
  const cool = hasHue(main) && main.h >= 200 && main.h <= 345;
  return cool ? tone(0.92, 0.009, 240) : tone(0.945, 0.03, 78);
};

const SPECS: Record<SurferTypeId, TypeSpec> = {
  // 1. Near-black base, a saturated main, and a neon point 110–160° away from the main.
  "dark-neon": {
    prefer: ["main", "point", "base"],
    fit: {
      base: u => (1 - ramp(u.l, 0.2, 0.3)) * (1 - ramp(u.c, 0.04, 0.08)),
      main: u => ramp(u.c, 0.07, 0.12) * within(u.l, 0.42, 0.82),
      point: u => ramp(u.c, 0.14, 0.2) * ramp(u.l, 0.5, 0.6),
    },
    derive: {
      main: u => { const base = darkBase(u); return { base, main: u, point: neonPoint(u, base) }; },
      point: u => {
        const h = richerHue(rotateHue(u.h, 135), rotateHue(u.h, -135), 0.56);
        const main = tone(0.56, Math.min(vivid(0.56, h).c * 0.85, Math.max(0.12, u.c * 0.85)), h);
        return { base: darkBase(main), main, point: u };
      },
      base: u => {
        const h = hasHue(u) || u.c >= 0.012 ? rotateHue(u.h, -20) : 262;
        const main = tone(0.6, vivid(0.6, h).c * 0.8, h);
        return { base: u, main, point: neonPoint(main, u) };
      },
    },
  },
  // 2. Ivory or silver paper, a deep main, and a warm signal point (orange, marigold) 100–125° from the main.
  "paper-ink": {
    prefer: ["main", "point", "base"],
    fit: {
      base: u => ramp(u.l, 0.86, 0.92) * (1 - ramp(u.c, 0.04, 0.07)),
      main: u => (1 - ramp(u.l, 0.5, 0.6)) * ramp(u.l, 0.14, 0.2) * ramp(u.c, 0.05, 0.09),
      point: u => band(u.h, 22, 92, 10) * ramp(u.c, 0.13, 0.18) * within(u.l, 0.55, 0.85),
    },
    derive: {
      main: u => { const base = paperBase(u); return { base, main: u, point: warmPoint(u, base) }; },
      point: u => {
        const a = rotateHue(u.h, 120), b = rotateHue(u.h, -120);
        const cool = (x: number) => x >= 120 && x <= 345;
        const h = cool(a) || !cool(b) ? a : b;
        const main = tone(0.38, Math.min(vivid(0.38, h).c * 0.85, 0.13), h);
        return { base: paperBase(main), main, point: u };
      },
      base: u => {
        const h = hasHue(u) || u.c >= 0.008 ? rotateHue(u.h, 85) : 154;
        const main = tone(0.38, Math.min(vivid(0.38, h).c * 0.85, 0.12), h);
        return { base: u, main, point: warmPoint(main, u) };
      },
    },
  },
  // 3. A saturated color field as base, near-black type as main, and a point on the base's complement side (145–175°).
  // The source also sets white type on sky blue; white cannot be 메인 here, because 메인 also fills buttons and links on a light page.
  "color-field": {
    prefer: ["base", "point", "main"],
    fit: {
      base: u => ramp(u.c, 0.09, 0.13) * within(u.l, 0.6, 0.97),
      main: u => (1 - ramp(u.c, 0.02, 0.04)) * (1 - ramp(u.l, 0.25, 0.32)),
      point: u => ramp(u.c, 0.15, 0.2),
    },
    derive: {
      base: u => ({ base: u, main: FIELD_INK, point: fieldPoint(u) }),
      point: u => {
        const h = richerHue(rotateHue(u.h, 155), rotateHue(u.h, -155), 0.76);
        const l = hueDistance(h, 105) < 25 ? 0.92 : 0.76;
        return { base: tone(l, vivid(l, h).c * 0.8, h), main: FIELD_INK, point: u };
      },
      // Black type sits on lemon yellow in the source set.
      main: u => { const base = tone(0.94, 0.2, 106); return { base, main: u, point: fieldPoint(base) }; },
    },
  },
  // 4. Three chromatic colors: a pastel or vivid base, a main far from it in hue or lightness, and the most saturated point in the gap between them.
  "trio-pop": {
    prefer: ["point", "main", "base"],
    fit: {
      base: u => ramp(u.c, 0.05, 0.08) * (u.l >= 0.6 ? 1 : 0.6),
      main: u => ramp(u.c, 0.06, 0.1),
      point: u => ramp(u.c, 0.15, 0.2),
    },
    derive: {
      main: u => { const base = tone(0.83, 0.08, rotateHue(u.h, 180)); return { base, main: u, point: gapPoint(base, u) }; },
      base: u => {
        const h = rotateHue(u.h, 150), l = u.l >= 0.6 ? 0.42 : 0.85;
        const main = tone(l, vivid(l, h).c * 0.8, h);
        return { base: u, main, point: gapPoint(u, main) };
      },
      point: u => {
        const base = tone(0.83, 0.08, rotateHue(u.h, 110));
        const h = rotateHue(u.h, -100), main = tone(0.42, vivid(0.42, h).c * 0.75, h);
        return { base, main, point: u };
      },
    },
  },
  // 5. One hue family, hierarchy by lightness, and a mid point carrying the family's strongest chroma ("light, not paint").
  // The source is a dark wall with light type (mocha / champagne / amber). On a light page the same family flips:
  // the light tint becomes the wide 베이스 and the dark tone carries type and buttons as 메인.
  "tone-on-tone": {
    prefer: ["point", "main", "base"],
    fit: {
      base: u => ramp(u.c, 0.02, 0.04) * (1 - ramp(u.c, 0.1, 0.14)) * ramp(u.l, 0.78, 0.85),
      // The dark tone is quiet (C ≈ .04 in the source); a saturated color belongs in the point.
      main: u => ramp(u.c, 0.025, 0.05) * (1 - ramp(u.c, 0.08, 0.12)) * (1 - ramp(u.l, 0.5, 0.6)),
      point: u => ramp(u.c, 0.09, 0.12) * within(u.l, 0.5, 0.78),
    },
    derive: {
      // A hueless pick has no family of its own; it borrows a warm one (60°, the source's mocha).
      base: u => ({ base: u, ...toneFamily(rotateHue(hueOr(u, 75), -15), ["main", "point"]) }) as Roles,
      main: u => ({ main: u, ...toneFamily(rotateHue(hueOr(u, 65), -5), ["base", "point"]) }) as Roles,
      point: u => ({ point: u, ...toneFamily(hueOr(u, 60), ["base", "main"]) }) as Roles,
    },
  },
  // 6. Quiet neutrals and one deep point from the base's complement side (burgundy for a near-gray base).
  // The source pairs two light neutrals; on a light page the second neutral is a dark one so 메인 stays visible.
  "neutral-mood": {
    prefer: ["point", "base", "main"],
    fit: {
      base: u => (1 - ramp(u.c, 0.06, 0.09)) * within(u.l, 0.45, 0.96),
      main: u => (1 - ramp(u.c, 0.05, 0.08)) * within(u.l, 0.15, 0.42),
      point: u => ramp(u.c, 0.07, 0.1),
    },
    derive: {
      base: u => ({ base: u, main: darkNeutral(u), point: deepPoint(u) }),
      main: u => { const base = tone(0.86, 0.022, rotateHue(hueOr(u, 75), 20)); return { base, main: u, point: deepPoint(base) }; },
      point: u => { const base = tone(0.86, 0.022, rotateHue(u.h, 180)); return { base, main: darkNeutral(base), point: u }; },
    },
  },
};

/** 110–160° from the main, leaning to ~138° (the source average), and light enough to glow on black. */
const neonPoint = (main: OklchColor, base: OklchColor) =>
  pickPoint(h => { const d = hueDistance(h, main.h); return band(d, 110, 160) * (0.85 + 0.15 * gaussian(d, 138, 15)); }, base, [0.62, 0.7, 0.78, 0.86, 0.92]);
function warmPoint(main: OklchColor, base: OklchColor) {
  return pickPoint(h => band(h, 22, 92, 6) * (0.5 + 0.5 * band(hueDistance(h, main.h), 95, 130)), base, [0.58, 0.64, 0.7, 0.78]);
}
const FIELD_INK = tone(0.2, 0, 0);
const fieldPoint = (base: OklchColor) => pickPoint(h => band(hueDistance(h, base.h), 145, 175), base, [0.46, 0.58, 0.64, 0.7]);
const gapPoint = (base: OklchColor, main: OklchColor) => pickPoint(h => ramp(Math.min(hueDistance(h, base.h), hueDistance(h, main.h)), 35, 90), base, [0.58, 0.64, 0.7, 0.86, 0.92], 0.15);
function toneFamily(h: number, roles: SurferRole[]): Partial<Roles> {
  const all: Roles = { base: tone(0.9, 0.05, rotateHue(h, 15)), main: tone(0.4, 0.05, rotateHue(h, 5)), point: tone(0.64, Math.max(0.12, vivid(0.64, h).c * 0.7), h) };
  return Object.fromEntries(roles.map(r => [r, all[r]]));
}
/** A dark, almost gray main in the base's hue (warm when the base has none). */
const darkNeutral = (base: OklchColor) => tone(0.28, 0.02, base.c >= 0.012 ? base.h : 60);
/** A deep point from the base's complement side; a near-gray base has no usable complement, so it gets deep burgundy (28°). */
const deepPoint = (base: OklchColor) => { const h = base.c >= 0.03 ? rotateHue(base.h, 180) : 28; return tone(0.38, Math.min(vivid(0.38, h).c, 0.13), h); };

/** Contrast of the text color the token engine will actually put on this color (it prefers white on saturated reds and blues). */
const textContrast = (c: OklchColor) => { const hex = toHex(c); return contrastRatio(getOnColor(hex), hex); };
/**
 * Every role can carry text (a point is often the CTA), so a generated role moves to the nearest
 * lightness where white or black text reaches 4.5:1. Hue and chroma intent stay; the picked color is never moved.
 */
function legible(c: OklchColor, onPage: boolean, minimum = 4.6): OklchColor {
  // Hover and pressed shift lightness by up to .11 (darker, or lighter below L .35); text has to survive those too.
  // 메인 and 포인트 also fill buttons, links and badges on the light page, so they must stand out from it (3:1).
  const ok = (x: OklchColor) => (!onPage || pageContrast(x) >= 3) &&
    [0, 0.06, 0.11].every(d => textContrast(fitCandidate(colorAt(x.l + (x.l < 0.35 ? d : -d), x.c, x.h))) >= minimum);
  if (ok(c)) return c;
  for (let step = 1; step <= 40; step++) for (const dir of [-1, 1]) {
    const moved = fitCandidate(colorAt(c.l + dir * step * 0.01, c.c, c.h));
    if (ok(moved)) return moved;
  }
  return c;
}
/** The light page the palette sits on (Neutral 50 is close to this). */
const PAGE = "#fafafa";
const pageContrast = (c: OklchColor) => contrastRatio(toHex(c), PAGE);

/**
 * Builds one role-based palette. `inputHex` keeps its exact value in whichever role it takes; the
 * other two roles are gamut-fitted and quantized. `role` forces a role; otherwise the best fit wins.
 */
export function generateSurferPalette(inputHex: string, type: SurferTypeId, role?: SurferRole): SurferPalette {
  const spec = SPECS[type], input = parseToOklch(inputHex);
  // 메인 fills buttons and links on the light page, so a picked color that fades into it cannot be 메인;
  // a near-white point would vanish too. Only the main needs full page contrast, so a neon point keeps its glow.
  const pc = pageContrast(input);
  const fits = { base: spec.fit.base(input), main: spec.fit.main(input) * ramp(pc, 1.4, 2.6), point: spec.fit.point(input) * ramp(pc, 1.05, 1.3) };
  const best = spec.prefer.reduce((top, r) => fits[r] > fits[top] + 1e-9 ? r : top, spec.prefer[0]);
  // When nothing fits, a color that fades into the page goes to the wide 베이스 rather than a role that must stand out.
  const inputRole = role ?? (fits[best] < 0.05 && pc < 2.2 ? "base" : best);
  const roles = spec.derive[inputRole](input);
  const hex = (r: SurferRole) => r === inputRole ? inputHex.toLowerCase() : toHex(legible(roles[r], r === "main"));
  return { type, inputRole, fits, base: hex("base"), main: hex("main"), point: hex("point") };
}
