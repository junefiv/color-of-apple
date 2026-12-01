import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { applyLinks } from "@/lib/html-export";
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
  it("reads a well-known document when there is no README (an agent skill's SKILL.md)", async () => {
    const files: Record<string, string> = { "SKILL.md": "---\nname: cli\ndescription: Run it\n---\n# CLI skill\n\nHow to run it." };
    const fetcher = async (url: string) => {
      const path = url.replace("https://raw.githubusercontent.com/o/skill/HEAD/", "");
      return { ok: path in files, status: path in files ? 200 : 404, text: async () => files[path] ?? "" };
    };
    const bundle = await fetchGithubBundle(parseGithub("https://github.com/o/skill")!, fetcher, async () => { throw new Error("listing not needed"); });
    expect(bundle.start).toBe("SKILL.md");
  });
  it("falls back to the folder's Markdown files when no known name exists", async () => {
    const files: Record<string, string> = { "notes/overview.md": "# Overview\n\nStart here.", "notes/usage.md": "# Usage\n\nRun it." };
    const fetcher = async (url: string) => {
      if (url.startsWith("https://api.github.com/repos/o/r/contents/notes")) return { ok: true, status: 200, text: async () => JSON.stringify([
        { name: "usage.md", path: "notes/usage.md", type: "file" }, { name: "CHANGELOG.md", path: "notes/CHANGELOG.md", type: "file" },
        { name: "overview.md", path: "notes/overview.md", type: "file" }, { name: "img", path: "notes/img", type: "dir" },
      ]) };
      const path = decodeURIComponent(url.replace("https://raw.githubusercontent.com/o/r/main/", ""));
      return { ok: path in files, status: path in files ? 200 : 404, text: async () => files[path] ?? "" };
    };
    const bundle = await fetchGithubBundle(parseGithub("https://github.com/o/r/tree/main/notes")!, fetcher);
    expect(bundle.start).toBe("notes/overview.md");
    expect(bundle.files.map(f => f.path)).toEqual(["notes/overview.md", "notes/usage.md"]);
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

describe("포인트 on emphasized words", () => {
  it("keeps the writer's bold and highlights as **…** and drops other marks", async () => {
    const { emphOf } = await import("@/lib/doc/types");
    expect(emphOf("작은 팀의 **브랜드** 스튜디오")).toBe("작은 팀의 **브랜드** 스튜디오");
    expect(emphOf("==핵심== 문구와 *기울임*, [링크](https://x) `코드`")).toBe("**핵심** 문구와 기울임, 링크 코드");
    expect(emphOf("가격 \\*할인\\*")).toBe("가격 *할인*");
  });
  it("carries emphasis into hero titles, section headings and card text", () => {
    const site = buildSite(readSingle("# 우리 동네 **꽃집**\n\n매일 아침 **계절 꽃**으로 다발을 만들어요.\n\n## 이런 **꽃**을 만들어요\n\n### 꽃다발\n**기념일** 선물용이에요.\n\n### 구독\n2주마다 보내요."));
    const nodes = site.pages[0].layout.nodes;
    const hero = nodes.find(n => n.kind === "hero")!.hero!;
    expect(hero.title).toBe("우리 동네 **꽃집**");
    expect(hero.body).toBe("매일 아침 **계절 꽃**으로 다발을 만들어요.");
    const cards = nodes.find(n => n.kind === "cards")!.cards!;
    expect(cards.title).toBe("이런 **꽃**을 만들어요");
    expect(cards.items[0].text).toBe("**기념일** 선물용이에요.");
    // Menus and the site name stay plain.
    expect(nodes[0].header?.items[0]?.label ?? "").not.toContain("**");
  });
  it("uses the AI's phrase when the document stresses nothing", () => {
    const source = readSingle("# 모퉁이 꽃집\n\n동네 꽃집이에요.\n\n## 소개\n\n글");
    const site = buildSite(source, { copy: { [source.root]: { highlight: "꽃집" } } });
    expect(site.pages[0].layout.nodes.find(n => n.kind === "hero")!.hero!.title).toBe("모퉁이 **꽃집**");
  });
  it("draws **…** as a 포인트 phrase", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Emph } = await import("@/components/builder/emphasis");
    expect(renderToStaticMarkup(createElement(Emph, { text: "우리 동네 **꽃집**" }))).toBe('우리 동네 <em class="pt-em">꽃집</em>');
  });
});

describe("README source turned into an intro site", () => {
  const fence = "```";
  const readme = [
    "# Motion Kit", "", "Make launch videos from reference clips.", "",
    "## Bundled scripts", "", fence + "bash",
    "# search ~2,000 curated launch videos", "python3 scripts/find_refs.py \"terminal devtool\" --limit 8",
    "# cut times, change peaks, contact sheet", "bash scripts/analyze_ref.sh \"<X post URL>\" refs/<slug>",
    "# looping video: first frame must equal last frame", "python3 scripts/loop_seam.py renders/out.mp4",
    fence, "",
    "## Project structure", "", fence,
    "motion-kit/", "├── scripts/        # helper scripts", "├── refs/           # downloaded references", "└── renders/        # outputs",
    fence, "",
    "## Notes", "", "This kit is long. ".repeat(60),
  ].join("\n");
  it("makes feature cards from commented commands, with the commands in modals", () => {
    const site = buildSite(readSingle(readme));
    const nodes = site.pages[0].layout.nodes;
    const scripts = nodes.find(n => n.name === "Bundled scripts")!;
    expect(scripts.kind).toBe("cards");
    expect(scripts.cards?.items.map(i => i.title)).toEqual(["Search ~2,000 curated launch videos", "Cut times, change peaks, contact sheet", "Looping video: first frame must equal last frame"]);
    expect(scripts.details?.["card:0"]).toContain("python3 scripts/find_refs.py");
    expect(validSiteDocument(site)).toBe(true);
  });
  it("summarises a folder tree and long text, with the full source behind 자세히 보기", () => {
    const nodes = buildSite(readSingle(readme)).pages[0].layout.nodes;
    const tree = nodes.find(n => n.name === "Project structure")!;
    expect(tree.kind).toBe("brief");
    expect((tree.block?.points as { label: string }[]).map(p => p.label)).toEqual(["scripts/ — helper scripts", "refs/ — downloaded references", "renders/ — outputs"]);
    expect(tree.details?.cta).toContain("├── scripts/");
    const notes = nodes.find(n => n.name === "Notes")!;
    expect(notes.kind).toBe("brief");
    expect(String(notes.block?.desc).length).toBeLessThanOrEqual(200);
    // Nothing on the intro page is a raw code block.
    expect(nodes.some(n => n.kind === "code")).toBe(false);
  });
  it("keeps code as code on document pages", () => {
    const source = readBundle([{ path: "index.md", text: "# Home\n\nHi.\n\n[Guide](guide.md)" }, { path: "guide.md", text: readme.replace("# Motion Kit", "# Guide") }], {});
    const guide = buildSite(source).pages.find(p => p.path !== "/")!;
    expect(guide.kind).toBe("doc");
    expect(String(guide.layout.nodes.find(n => n.kind === "docpage")?.block?.md)).toContain("python3 scripts/find_refs.py");
  });
  it("turns details into modals that open by :target on export", () => {
    const dom = new JSDOM(`<div id="root"><section data-id="n1"><div data-edit="card:0"><b>Search</b></div><div class="coa-modal" data-detail="card:0" aria-hidden="true"><div class="coa-modal-card"><span class="coa-modal-close">×</span><p>code</p></div></div></section></div>`);
    const root = dom.window.document.getElementById("root") as unknown as HTMLElement;
    applyLinks(root, [{ id: "n1", kind: "cards", details: { "card:0": "code" }, children: [] }], h => h, "");
    const modal = root.querySelector(".coa-modal")!;
    expect(modal.id).toMatch(/^d-/);
    expect(root.querySelector('[data-edit="card:0"]')?.parentElement?.getAttribute("href")).toBe(`#${modal.id}`);
    expect(modal.querySelector("a.coa-modal-close")?.getAttribute("href")).toBe("#");
  });
});

describe("every link leads somewhere", () => {
  it("rewrites full addresses into the same repository so those files become pages", async () => {
    const { sameRepoRelative } = await import("@/lib/doc/github");
    const t = { owner: "o", repo: "my.repo" };
    expect(sameRepoRelative("[A](https://github.com/o/my.repo/blob/main/docs/a.md) [B](https://raw.githubusercontent.com/o/my.repo/HEAD/b.md) [C](https://github.com/x/y/blob/main/c.md)", t))
      .toBe("[A](/docs/a.md) [B](/b.md) [C](https://github.com/x/y/blob/main/c.md)");
  });
  it("turns a related-links list into link cards that open each page", () => {
    const source = readBundle([
      { path: "README.md", text: "# Kit\n\nA kit.\n\n## Related\n\n- [Workflow guide](docs/workflow.md) — how a reel is made\n- [Design rules](docs/design.md) — colors and type\n- [Changelog](CHANGELOG.md)" },
      { path: "docs/workflow.md", text: "# Workflow\n\n글" }, { path: "docs/design.md", text: "# Design\n\n글" }, { path: "CHANGELOG.md", text: "# Changelog\n\n글" },
    ], { root: "README.md", keepFolders: true });
    const site = buildSite(source);
    const related = site.pages[0].layout.nodes.find(n => n.name === "Related")!;
    expect(related.kind).toBe("cards");
    expect(related.cards?.items.map(i => [i.title, i.text])).toEqual([["Workflow guide", "how a reel is made"], ["Design rules", "colors and type"], ["Changelog", ""]]);
    const paths = Object.fromEntries(site.pages.map(p => [p.title, p.path]));
    expect(related.links).toEqual({ "card:0": paths.Workflow, "card:1": paths.Design, "card:2": paths.Changelog });
  });
  it("splits 'Title — body' items and keeps long processes on a timeline", () => {
    const steps = Array.from({ length: 10 }, (_, i) => `${i + 1}. Step${i + 1} — does thing ${i + 1}`).join("\n");
    const site = buildSite(readSingle(`# P\n\n소개\n\n## Workflow\n\n${steps}`));
    const node = site.pages[0].layout.nodes.find(n => n.kind === "steps")!;
    expect(node.block?.variant).toBe("timeline");
    expect((node.block?.items as { title: string; body: string }[])[0]).toMatchObject({ title: "Step1", body: "does thing 1" });
  });
  it("gives the hero keywords or a notice instead of an orb, and closes a repository site with a CTA band", () => {
    const md = "# Kit\n\nMake reels.\n\n## Install\n\nnpm i kit\n\n## Workflow\n\n글\n\n## Design\n\n글\n\n## Scripts\n\n글\n\n## License\n\nMIT";
    const looks = Array.from({ length: 6 }, (_, seed) => { const src = readSingle(md); src.homepage = "https://github.com/o/kit"; return buildSite(src, { seed }).pages[0].layout.nodes; });
    for (const nodes of looks) {
      const hero = nodes.find(n => n.kind === "hero")!.hero!;
      expect(hero.mark).toBe("none");
      const cta = nodes.find(n => n.kind === "cta")!;
      expect(cta.cta?.primary).toBe("GitHub에서 보기");
      expect(cta.links).toMatchObject({ primary: "https://github.com/o/kit", secondary: "#install" });
    }
    // Across seeds the topics show up either running in the hero or as a band right under it.
    expect(looks.some(nodes => nodes.find(n => n.kind === "hero")!.hero!.ticker)).toBe(true);
  });
});
