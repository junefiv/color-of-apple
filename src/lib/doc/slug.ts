// URL and anchor slugs that keep Korean (and any letter) as written: "회사 소개" → "회사-소개".
export function slugify(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/\p{Extended_Pictographic}️?/gu, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}
export function uniqueSlug(text: string, taken: Set<string>, fallback = "page"): string {
  const base = slugify(text) || fallback;
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  taken.add(slug);
  return slug;
}
