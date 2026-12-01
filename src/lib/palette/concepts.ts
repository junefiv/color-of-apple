import type { PaletteConcept, PaletteConceptId } from "./types";
export const DEFAULT_PALETTE_ID: PaletteConceptId = "soft-harmony";
// Role names shown to people: 베이스 (wide areas) · 메인 (big type, the subject) · 포인트 (small, the most saturated).
// Tokens keep their primary / secondary / accent keys: 메인 → primary, 베이스 → secondary, 포인트 → accent.
export const PALETTE_CONCEPTS: PaletteConcept[] = [
  { id: "soft-harmony", name: "Soft Harmony", nameKo: "소프트 하모니", group: "soft-natural", tags: ["calm"], impression: { ko: "고른 색을 메인으로, 채도를 낮춘 부드러운 조화", en: "Your color as main in a softly damped harmony" } },
  { id: "dark-neon", name: "Dark Neon", nameKo: "다크 네온", group: "expressive", tags: ["vivid", "contrast"], impression: { ko: "검정에 가까운 베이스, 선명한 메인, 네온 포인트", en: "A near-black base, a vivid main and a neon point" } },
  { id: "paper-ink", name: "Paper Ink", nameKo: "페이퍼 잉크", group: "professional", tags: ["calm", "contrast"], impression: { ko: "아이보리·실버 베이스에 진한 메인과 따뜻한 신호색 포인트", en: "Ivory or silver paper, a deep main and a warm signal point" } },
  { id: "color-field", name: "Color Field", nameKo: "컬러 면", group: "expressive", tags: ["vivid"], impression: { ko: "선명한 색 면에 흰색·검정 글자, 보색 쪽 포인트", en: "A bold color field, white or black type and a complementary point" } },
  { id: "trio-pop", name: "Trio Pop", nameKo: "트리오 팝", group: "expressive", tags: ["vivid"], impression: { ko: "세 가지 유채색, 가장 선명한 포인트가 빈 색상을 채움", en: "Three chromatic colors, the brightest point filling the gap" } },
  { id: "tone-on-tone", name: "Tone on Tone", nameKo: "톤온톤", group: "harmony", tags: ["calm"], impression: { ko: "한 색 계열을 명도로 나누고 포인트는 빛처럼", en: "One hue family split by lightness, the point used like light" } },
  { id: "neutral-mood", name: "Neutral Mood", nameKo: "뉴트럴 무드", group: "professional", tags: ["calm"], impression: { ko: "차분한 뉴트럴 둘에 깊은 포인트 하나", en: "Two quiet neutrals and one deep point" } },
];
export const PALETTE_CONCEPT_MAP = Object.fromEntries(PALETTE_CONCEPTS.map(c => [c.id, c])) as Record<PaletteConceptId, PaletteConcept>;
// Saved projects, share links and community posts may carry an ID from an earlier engine; each resolves to the closest current type.
const LEGACY: Record<string, PaletteConceptId> = {
  "near-harmony": "soft-harmony", analog: "soft-harmony", tonal: "tone-on-tone", "split-contrast": "color-field", triadic: "trio-pop", neutralized: "neutral-mood",
  balance: "soft-harmony", neighbor: "soft-harmony", "generic-gradient": "soft-harmony", "analogous-flow": "soft-harmony", "fresh-air": "soft-harmony", "skip-shade": "soft-harmony",
  monochrome: "tone-on-tone", cube: "tone-on-tone", shades: "tone-on-tone",
  complement: "color-field", "split-complement": "color-field", collective: "color-field", squash: "color-field", "skip-gradient": "color-field", highlight: "dark-neon",
  triad: "trio-pop", square: "trio-pop", playful: "trio-pop", dotting: "trio-pop", "twisted-spot": "trio-pop", threedom: "trio-pop", "vivid-pop": "dark-neon", "random-shades": "trio-pop",
  "soft-pastel": "soft-harmony", dusty: "soft-harmony", natural: "soft-harmony", matching: "soft-harmony", friend: "soft-harmony", earthy: "soft-harmony", dust: "soft-harmony", discreet: "soft-harmony", "muted-calm": "soft-harmony",
  clean: "paper-ink", "minimal-gray": "neutral-mood", "warm-neutral": "neutral-mood", "cool-neutral": "neutral-mood", classy: "neutral-mood", editorial: "paper-ink", pin: "neutral-mood", spot: "neutral-mood", switch: "neutral-mood", "small-switch": "neutral-mood", "grey-friends": "neutral-mood",
};
export function isPaletteConceptId(id: string): id is PaletteConceptId { return Object.hasOwn(PALETTE_CONCEPT_MAP, id); }
export function resolvePaletteId(id?: string | null): PaletteConceptId { return id && isPaletteConceptId(id) ? id : id && Object.hasOwn(LEGACY, id) ? LEGACY[id] : DEFAULT_PALETTE_ID; }
export function getPaletteConcept(id?: string | null) { return PALETTE_CONCEPT_MAP[resolvePaletteId(id)]; }
export function conceptsInGroup(group?: PaletteConcept["group"] | "all") { return !group || group === "all" ? PALETTE_CONCEPTS : PALETTE_CONCEPTS.filter(c => c.group === group); }
