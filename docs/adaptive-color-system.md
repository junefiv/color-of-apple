# Adaptive color system (engine 2.2)

The production entry points are `generatePalette` and `generateColorSystem`. The home previews, the seven-palette picker, result previews, token panel, and exports use this engine. The picker offers **Soft Harmony** plus **six role-based types**. Saved palette IDs from earlier engines (Near Harmony, Tonal, Analog, Split Contrast, Triadic, Neutralized and the older preset names) resolve to the closest current palette in `src/lib/palette/concepts.ts`.

## Roles: 베이스 · 메인 · 포인트

People see three role names instead of Primary / Secondary / Accent:

| Role | Shown as | What it covers | Token keys |
| --- | --- | --- | --- |
| Main | 메인 | Big type, titles, the subject, main actions | `primary.*` |
| Base | 베이스 | The widest colored areas: hero, section bands, cards. **Not** the page background, which stays a readable neutral (`background.*`) | `secondary.*` |
| Point | 포인트 | The smallest area and usually the strongest color: CTA emphasis, short phrases, badges, small objects (5–10% of the surface) | `accent.*` |

Token keys keep their `primary / secondary / accent` names so exports and existing code stay compatible; only labels changed (`src/lib/copy/ko.ts`, `en.ts`, builder color options).

**The picked color is not always 메인.** Soft Harmony keeps it as 메인. Each role-based type tries it as 베이스, 메인 and 포인트, keeps the role it fits best, and derives the other two. Its exact HEX stays in that role; `GeneratedPalette.inputRole` and `SpacePalette.inputRole` say which, and the picker shows it ("내 색 · 포인트").

## Role-based types (`src/lib/palette/surfer.ts`)

Derived from 15 published three-color combinations (five Instagram Reels by the AI design creator ai_surfer_club, measured in OKLCH on 2026-12-01). Across them the point is the most saturated color in 10 of 15 (mean C .182, 1.6× the main) and sits on two signal hues: red–orange 26–40° (7) and acid lime 116–122° (3).

| Type | 베이스 | 메인 | 포인트 | Source count |
| --- | --- | --- | --- | --- |
| Dark Neon `dark-neon` | Near black, L < .2 | Saturated | 110–160° from the main (leaning to 138°), neon | 5 |
| Paper Ink `paper-ink` | Ivory or silver, L > .9 | Deep, L < .5 | Warm signal hue (22–92°), 95–130° from the main | 2 |
| Color Field `color-field` | A saturated mid-to-light field (L ≥ .6) | Near black | 145–175° from the base | 2 |
| Trio Pop `trio-pop` | Chromatic (pastel or vivid) | Chromatic, far in hue or lightness | The most saturated, in the hue gap between the two | 3 |
| Tone on Tone `tone-on-tone` | Light tint of the family | Dark tone of the family | Mid lightness, the family's strongest chroma (≤ 25° apart) | 1 |
| Neutral Mood `neutral-mood` | Quiet neutral, light or mid | Dark, almost gray neutral | Deep, from the base's complement side (burgundy for near-gray bases) | 2 |

**Adapted for a light page.** In the source compositions the base is the canvas and the main is type set on it. Here the page background is a light neutral and 메인 also fills buttons, links and focus rings, so it must stand out from the page. Three types are therefore the light-page version of their source: Color Field uses near-black type (the source's lemon + charcoal case; its white-on-sky-blue case cannot work as a UI main), and Tone on Tone and Neutral Mood flip so the light tone becomes the wide 베이스 and the dark tone carries type as 메인 (the source's mocha wall becomes the main, its champagne title the base). A picked color that fades into the page (contrast with `#fafafa` under about 2.6:1) does not take 메인, and one that fits no role at all goes to 베이스.

Each type has three role fits (0–1, from lightness and chroma windows) and a preferred role order that breaks ties. Generated points are searched over the hue wheel: the structural rule weighs .5, signal hues .2, chroma .2 and contrast with the base .1, and chroma is capped at .22 because the gamut edge reads as raw RGB. Every generated role is then moved to the nearest lightness where the text color the engine will put on it (`getOnColor`) reaches 4.5:1, also at the hover and pressed shades; a generated 메인 must also reach 3:1 against the page. Points are exempt from the page rule so a neon point (lime on black) keeps its glow. The picked color itself is never moved, so a picked color that cannot carry readable text (for example `#ff2da8`) still reports `accessible: false`, as it does in Soft Harmony.

The three role colors feed the same downstream pipeline as Soft Harmony through `fixedBrandPalette`: 메인 → primary scale and actions, 베이스 → secondary, 포인트 → accent, with the brand character weighted .50 / .20 / .30.

## Element mapping

Sample services and builder blocks map UI elements to roles as below. The rules merge ai_surfer_club's 넓게 / 크게 / 작게, the 60-30-10 proportion (obaidr1/color-theory-ui-skill), Radix Colors' step uses (app background 1–2, component backgrounds 3–5, borders 6–8, solid fills 9–10, text 11–12), Realtime Colors' "primary for main CTAs and sections", and ui-ux-pro-max's one-primary-CTA and contrast rules (text 4.5:1, UI parts and focus 3:1).

ai_surfer_club labels the roles himself on three cards: 베이스 = "배경", "배경·벽", "상단 바·베이스 톤"; 메인 = "제목·3D 타이포", "제목·메뉴·버튼", "제목·컵"; 포인트 = "포인트·눈알 오브제", "포인트·햇살·역광", "포인트·제품 배경·버튼". In his other designs every filled CTA is the point color (Seoul Run "Join", Sound Waves "GET TICKETS", Sparking "SHOP NOW", Hear the Warmth, Velvet Mornings), while outline buttons use the main or ink color. The table follows those labels; where a UI needs more (body text, inputs, status), the other sources decide.

| Element | Token | Why |
| --- | --- | --- |
| Page background | `--color-bg-canvas` (neutral) | The 60%: a readable neutral, so text and status colors keep working in both modes |
| Hero, key summary card, first banner, section band | `--color-secondary-default` + `--color-secondary-on`; supporting text `color-mix(on 72%, base)` | 베이스 = 배경·벽: the widest colored area (the 30%) |
| Big type on a 베이스 band (hero title, the summary figure) | `--color-base-title`: 메인 when it holds 3:1 on the base, else the base's on-color | 메인 = 제목 |
| Page titles (h1) on the neutral page | `--color-title` (메인 made readable at 4.5:1) | 메인 = 제목 |
| Section headings, body, muted text | `--color-text-primary` / `-secondary` / `-tertiary` | Brand colors are not body text |
| Cards, panels, inputs | `--color-surface-*`, `--color-border-subtle` / `-default` | Neutral components keep the brand roles rare |
| Links | `--color-link` (메인 made readable) | |
| The screen's one filled CTA (hero search, the page's add button, the banner CTA) | `--color-cta-*`: 포인트 and its on-color in every state; 메인 when text cannot be read on the point | 포인트 = 버튼 (filled) |
| Regular buttons (Save, Apply, dialogs) | `--color-primary-default` + `--color-primary-on`, hover / pressed | 메인 = 메뉴·버튼 |
| Selected nav, tabs, segments, pagination | `--color-primary-selected` + `--color-primary-text` | A second cue (weight, indicator) as well as color |
| Switches, checks, sliders, progress on neutral | `--color-primary-default` | Interactive 메인 |
| Badges, counts, NEW / SALE tags, ratings, discount figures, small marks on a 베이스 band | `--color-accent-default` + `--color-accent-on`, or `--color-accent-subtle` + `--color-accent-text` | 포인트: the 10%, small and strongest |
| Focus ring | `--color-focus-ring` | 3:1 against the surface |
| Success / warning / danger / info | status tokens only | Never a brand role |

Any text on a brand fill uses that fill's own on-color (`--color-*-on`). A fixed white or surface color can disappear on a light point such as lime.

## Soft Harmony brand generation

1. Preserve the opaque input color and convert it to OKLCH.
2. Classify brightness (dark < .40, light > .72), chroma (muted < .08, vivid > .18), temperature, and eight hue zones.
3. Normalize strength as `clamp(C * lightnessWeight(L) / .28, 0, 1)`. The weight is .75 below .35, 1 through .70, and .80 above .70.
4. Generate 30 deterministic Secondary candidates, ±30° × hue-zone factor (×0.8, 1, 1.2) with five lightness/chroma variants. The Secondary keeps `.55 − .20 × strength` of the primary chroma (`.90` for muted primaries) at `min(.94, L + .15)`.
5. Score each candidate: harmony .30, role separation .25, chroma balance .20, lightness balance .15, retained gamut chroma .10. Harmony and balance terms use Gaussian distances.
6. Add chroma-weighted Accent headroom to the Secondary pre-score, then retain the top eight candidates without confirming a Secondary.
7. For each retained Secondary, search the entire hue circle at 6° intervals with three lightness and three chroma variants: 540 Accent candidates per Secondary, 4,320 pairs in total. Chroma-weighted circular means handle the 0°/360° seam and reduce the hue influence of almost-neutral colors. Provisional character comes from Primary and the candidate Secondary, avoiding circular dependence.
8. Score Accent strategy fit (a wide Gaussian around the opposite of the occupied hue cluster), occupied-hue separation, role contrast, chroma fit, lightness fit, brand fit, and retained gamut chroma. Accent chroma targets are damped to .65 and candidates above the target are penalized, which keeps the accent gentle. All scores use gamut-fitted, quantized HEX colors.
9. Evaluate every pair with `SecondaryPreScore * .35 + AccentScore * .35 + ThreeColorBalance * .30`. Balance considers hue distribution, visual hierarchy, chroma hierarchy, lightness distribution, and role distinctness. Confirm Secondary and Accent together from the highest-scoring pair, without an iterative feedback loop.
10. Derive final Brand Character from Primary/Secondary/Accent with .50/.20/.30 weights. All downstream scales, semantic roles, actions and statuses use the final pair.

Soft Harmony is the only searched palette; the six searched strategies of engine 2.1 were removed in 2.2 in favor of the role-based types. Candidate diagnostics, Accent score components, shortlisted pair winners, the selected pair, search counts, input analysis, and character are available in `tokens.system` and JSON exports. Generation uses no randomness.

## Primitives and semantic roles

Brand scales and Neutral use 50–950 with OKLCH lightness targets `.98, .95, .90, .84, .74, .64, .52, .42, .32, .23, .16`. The nearest lightness step preserves the exact brand base; it is not forced to 500. Chroma diminishes at the ends. Gamut fitting performs a bounded chroma search while preserving L/H.

Neutral receives a low chroma warm/cool bias from the complete brand, with white/black endpoints for compatibility. Semantic foundations use Neutral, then test actual quantized HEX contrast across canvas, subtle, default, raised and overlay surfaces. Corrections retain the original hue where possible. Disabled roles use almost achromatic colors.

Actions expose Default, Hover, Pressed, Selected, Focus and Disabled, including separate foregrounds for Hover and Pressed. Ordinary bases darken; bases below .35 lightness brighten. Brand contrast determines the state shift. Selected foregrounds are checked against their own selected background. Focus rings are checked against UI surfaces.

## Status

Status hue candidates stay within semantic boundaries: Success 138–155°, Warning 75–95°, Danger 20–30°, Info 230–260°. Brand harmony cannot move a status outside these ranges. Character modifies their chroma and lightness. Each status exposes Surface, Surface Strong, Border, Default, Text, Icon, Hover, Pressed, Disabled, and state foregrounds. Status Text is checked against both status surfaces.

## Integration and verification

`tokens.system` contains primitive scales, base anchors, actions, statuses, character, analysis and diagnostics. Flat palette fields remain compatibility aliases for previews. Semantic exports additionally contain `action`, `status`, `selected`, `focus`, and `disabled` roles. The token panel exposes these states alongside the original foundation tokens.

Regression tests cover classification, chroma adaptation, candidate selection, Secondary-dependent Accent placement, each role-based type's rule against its source combinations and the picked color's role (`tests/surfer-palette.test.ts`), monotonic anchored scales, sRGB fitting, status hue boundaries, readable text/state/focus pairs in both modes, and component/CSS export wiring. Color-only checks do not establish complete WCAG compliance for a finished interface.
