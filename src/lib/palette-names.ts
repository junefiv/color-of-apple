import type { Locale } from "@/lib/copy";
import { getPaletteConcept, resolvePaletteId } from "@/lib/palette";
import type { SurferRole } from "@/lib/palette";

export function paletteName(id: string, locale: Locale = "en") {
  const concept = getPaletteConcept(id);
  return locale === "ko" ? concept.nameKo : concept.name;
}

/** People-facing role names: 베이스 (wide areas), 메인 (big type, the subject), 포인트 (small, the strongest color). */
export function roleName(role: SurferRole, locale: Locale = "en") {
  return locale === "ko" ? { base: "베이스", main: "메인", point: "포인트" }[role] : { base: "Base", main: "Main", point: "Point" }[role];
}

export { resolvePaletteId };
