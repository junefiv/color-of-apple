import { describe, expect, it } from "vitest";
import { fetchGithubBundle, linkedDocs, parseGithub, rawGithub } from "@/lib/doc/github";
import { readBundle, readSingle } from "@/lib/doc/bundle";
import { buildSite, candidatesFor, cutPage } from "@/lib/doc/build";
import { mergeSite } from "@/lib/doc/merge";
import { placementVars } from "@/lib/section-surface";
import { validSiteDocument } from "@/lib/site";

describe("GitHub", () => {
  it("reads repository, folder and file addresses", () => {
    expect(parseGithub("https://github.com/vercel/next.js")).toEqual({ owner: "vercel", repo: "next.js", ref: "HEAD", path: "", file: false });
    expect(parseGithub("github.com/o/r.git")).toMatchObject({ owner: "o", repo: "r" });
    expect(parseGithub("https://github.com/o/r/tree/main/docs")).toEqual({ owner: "o", repo: "r", ref: "main", path: "docs", file: false });
    expect(parseGithub("https://github.com/o/r/blob/dev/guide/start.md")).toEqual({ owner: "o", repo: "r", ref: "dev", path: "guide/start.md", file: true });
    expect(parseGithub("https://gitlab.com/o/r")).toBeNull();
    expect(rawGithub({ owner: "o", repo: "r", ref: "HEAD" }, "docs/한글 문서.md")).toBe("https://raw.githubusercontent.com/o/r/HEAD/docs/%ED%95%9C%EA%B8%80%20%EB%AC%B8%EC%84%9C.md");
  });
  it("follows relative Markdown links only", () => {
    expect(linkedDocs("[a](docs/a.md) [b](./b.md#x) [c](https://x.y/c.md) [img](logo.png) [dir](docs/guide) <a href=\"../up.md\">up</a>", "sub/README.md"))
      .toEqual(["sub/docs/a.md", "sub/b.md", "sub/docs/guide", "up.md"]);
  });
  it("finds the README and the documents it links to, then builds pages and menus from them", async () => {
    const repo: Record<string, string> = {
      "README.md": "# My Tool\n\n작은 도구예요.\n\n[시작하기](docs/start.md) · [설정](docs/config.md)\n\n![logo](assets/logo.png)\n\n## 기능\n\n### 빠름\n빨라요\n\n### 쉬움\n쉬워요",
      "docs/start.md": "# 시작하기\n\n설치해요.\n\n## 설치\n\n```bash\nnpm i my-tool\n```\n\n[설정 보기](config.md) · [소스](../src/index.ts)",
      "docs/config.md": "# 설정\n\n옵션을 바꿔요.\n\n## 옵션\n\n글",
    };
    const fetcher = async (url: string) => {
      const path = decodeURIComponent(url.replace(/^https:\/\/raw\.githubusercontent\.com\/o\/r\/HEAD\//, ""));
      return { ok: path in repo, status: path in repo ? 200 : 404, text: async () => repo[path] ?? "" };
    };
    const bundle = await fetchGithubBundle(parseGithub("https://github.com/o/r")!, fetcher);
    expect(bundle.start).toBe("README.md");
    expect(bundle.files.map(f => f.path)).toEqual(["README.md", "docs/start.md", "docs/config.md"]);
    const used = new Set<string>();
    const source = readBundle(bundle.files, { kind: "github", root: bundle.start, keepFolders: true, images: used, external: p => `https://github.com/o/r/blob/HEAD/${p}` });
    expect([...used]).toEqual(["assets/logo.png"]);
    const site = buildSite(source, { images: src => src.replace("bundle:", "https://raw.githubusercontent.com/o/r/HEAD/") });
    expect(validSiteDocument(site)).toBe(true);
    const paths = site.pages.map(p => p.path);
    expect(paths).toEqual(expect.arrayContaining(["/", "/시작하기", "/설정"]));
    const header = site.pages[0].layout.nodes[0];
    expect(header.header?.items.map(i => i.label)).toEqual(["시작하기", "설정"]);
    expect(Object.values(header.links ?? {})).toEqual(expect.arrayContaining(["/시작하기", "/설정"]));
    // A link to a file that was not fetched opens on GitHub instead of going nowhere.
    const start = site.pages.find(p => p.path === "/시작하기")!;
    const md = String(start.layout.nodes.find(n => n.kind === "docpage")?.block?.md ?? "");
    expect(md).toContain("](/설정)");
    expect(md).toContain("](https://github.com/o/r/blob/HEAD/src/index.ts)");
  });
  it("reports a repository without a README", async () => {
    await expect(fetchGithubBundle(parseGithub("https://github.com/o/empty")!, async () => ({ ok: false, status: 404, text: async () => "" }))).rejects.toThrow("readme_not_found");
  });
});

const landing = `# 공방\n\n도자기 공방이에요.\n\n## 수업\n\n### 원데이\n2시간 수업\n\n### 정규반\n4주 과정\n\n### 키즈\n어린이 수업\n\n## 숫자\n\n- **120+** 수강생\n- **4.9** 평점\n- **7년** 운영\n\n## 과정\n\n1. **예약**: 날짜를 골라요\n2. **수업**: 만들어요\n3. **수령**: 2주 뒤 받아요\n\n## 키워드\n\n- 도자기\n- 라탄\n- 원데이\n- 정규반\n- 키즈\n- 선물\n\n## 공지\n\n> [!NOTE] 12월 할인 이벤트\n> 12/31까지 정규반 20% 할인\n\n## 두 칸\n\n## 문의\n\n궁금하면 물어보세요.\n\n[문의하기](mailto:a@b.c)\n`;

describe("richer layouts", () => {
  it("draws the same site for the same seed and another look for another seed", () => {
    const a = buildSite(readSingle(landing), { seed: 1 }), b = buildSite(readSingle(landing), { seed: 1 });
    const looks = (s: typeof a) => s.pages[0].layout.nodes.map(n => JSON.stringify([n.kind, n.block?.variant ?? n.block?.layout ?? n.block?.style ?? n.cards?.variant ?? n.hero?.layout, n.block?.surface ?? n.cards?.surface ?? n.hero?.surface]));
    expect(looks(a)).toEqual(looks(b));
    const variants = new Set(Array.from({ length: 8 }, (_, i) => looks(buildSite(readSingle(landing), { seed: i })).join("|")));
    expect(variants.size).toBeGreaterThan(1);
    for (let i = 0; i < 8; i++) expect(validSiteDocument(buildSite(readSingle(landing), { seed: i }))).toBe(true);
  });
  it("uses a keyword band, an event strip and a 베이스 band", () => {
    const site = buildSite(readSingle(landing), { seed: 3 });
    const kinds = site.pages[0].layout.nodes.map(n => n.kind);
    expect(kinds).toContain("marquee");
    expect(kinds).toContain("promo");
    const surfaces = site.pages[0].layout.nodes.map(n => n.block?.surface ?? n.cards?.surface ?? n.cta?.surface ?? n.hero?.surface);
    expect(surfaces).toContain("secondary");
  });
  it("lays Notion columns out as a layout with one cell per column", () => {
    const page = { ref: "p", title: "p", icon: "", cover: "", meta: {}, children: [], blocks: [
      { type: "heading" as const, depth: 2 as const, text: "비교" },
      { type: "columns" as const, columns: [[{ type: "paragraph" as const, text: "왼쪽", md: "왼쪽", links: [] }], [{ type: "paragraph" as const, text: "오른쪽", md: "오른쪽", links: [] }]] },
    ] };
    const { sections } = cutPage(page);
    expect(candidatesFor(sections[0], { position: 0, total: 1 })[0].kind).toBe("section");
    const site = buildSite({ kind: "notion", label: "p", root: "p", pages: { p: page } });
    const layout = site.pages[0].layout.nodes.find(n => n.kind === "section")!;
    expect(layout.children.filter(c => c.kind === "frame").length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(layout)).toContain("오른쪽");
    expect(validSiteDocument(site)).toBe(true);
  });
  it("rerolls the design but keeps the header and footer", () => {
    const first = buildSite(readSingle(landing), { seed: 1 });
    const header = first.pages[0].layout.nodes[0];
    const edited = { ...first, pages: [{ ...first.pages[0], layout: { ...first.pages[0].layout, nodes: [{ ...header, header: { ...header.header!, arrangement: "minimal" as const } }, ...first.pages[0].layout.nodes.slice(1)] } }] };
    const redrawn = mergeSite(edited, buildSite(readSingle(landing), { seed: 99 }), true);
    expect(redrawn.pages[0].layout.nodes[0].header?.arrangement).toBe("minimal");
    expect(redrawn.pages[0].layout.nodes[0].id).toBe(header.id);
    expect(validSiteDocument(redrawn)).toBe(true);
  });
});

describe("role placement after ai_surfer_club", () => {
  it("puts 메인 titles and 포인트 marks over a 베이스 band, not the band's on-color", () => {
    const base = placementVars("secondary");
    expect(base["--sc-title"]).toBe("var(--color-base-title,var(--color-secondary-on,#fff))");
    expect(base["--sc-cta"]).toBe("var(--color-cta-default,var(--color-primary-default))");
    const plain = placementVars("surface");
    expect(plain["--sc-page-title"]).toBe("var(--color-title,var(--color-text-primary,#303039))");
    expect(plain["--sc-mark"]).toBe("var(--color-accent-text,var(--color-primary-default))");
    // Copy on a photo keeps the photo's light text; no brand role is assumed there.
    expect(placementVars("transparent")["--sc-cta"]).toBe("var(--color-text-inverse,#fff)");
  });
});

describe("README details", () => {
  it("leaves a table of contents out of the intro and tells same-titled pages apart", () => {
    const source = readBundle([
      { path: "README.md", text: "# Tool\n\nA tool.\n\n- [Install](#install)\n- [Usage](#usage)\n- [License](#license)\n\n[中文](Readme_zh-CN.md)\n\n## Install\n\nnpm i\n\n## Usage\n\nRun it." },
      { path: "Readme_zh-CN.md", text: "# Tool\n\n工具。" },
    ], { root: "README.md", keepFolders: true });
    expect(source.pages["Readme_zh-CN.md"].title).toBe("Tool (Readme zh CN)");
    const site = buildSite(source);
    expect(JSON.stringify(site.pages[0].layout.nodes.find(n => n.name === "소개 글") ?? "")).not.toContain("(#install)");
  });
});
