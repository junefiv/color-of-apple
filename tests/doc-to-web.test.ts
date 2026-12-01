import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/lib/doc/markdown";
import { readBundle, readSingle } from "@/lib/doc/bundle";
import { buildSite, candidatesFor, cutPage, rebuildSection, sectionCandidates } from "@/lib/doc/build";
import { notionPageId, notionToSource } from "@/lib/doc/notion";
import { mergeSite } from "@/lib/doc/merge";
import { toMarkdown } from "@/lib/doc/to-markdown";
import { validLayoutDocument } from "@/lib/page-layout";
import { relativeHref, shareChrome, validSiteDocument } from "@/lib/site";

const landing = `---
title: 사과농장 스튜디오
description: 문서로 만드는 웹사이트
---
# 사과농장 스튜디오

작은 팀이 만드는 브랜드 디자인 스튜디오예요.

[상담 신청하기](https://example.com/contact) [포트폴리오](./work.md)

## 우리가 하는 일

### 🎨 브랜딩
로고와 브랜드 가이드를 만들어요.

### 💻 웹사이트
노션 문서를 웹사이트로 바꿔요.

### 📦 패키지
제품 패키지를 디자인해요.

## 숫자로 보는 우리

- **120+** 누적 고객사
- **98%** 재계약률
- **7년** 업력

## 진행 과정

1. **상담**: 무엇이 필요한지 들어요
2. **기획**: 방향을 정해요
3. **디자인**: 시안을 만들어요
4. **오픈**: 함께 공개해요

## 자주 묻는 질문

> [!faq]- 기간은 얼마나 걸리나요?
> 보통 4주예요.

> [!faq]- 수정은 몇 번 되나요?
> 세 번까지 무료예요.

## 고객 후기

> 정말 빠르고 꼼꼼했어요.
>
> — 김민지, 카페 대표

> 문서만 줬는데 사이트가 나왔어요.
>
> — 이준호, 스타트업

## 연혁

### 2019 창업
### 2021 첫 해외 고객
### 2024 팀 10명

## 요금

| 구분 | 베이직 | 프로 |
| --- | --- | --- |
| 월 요금 | 9,900원 | 29,000원 |
| 페이지 | 1개 | 무제한 |

## 이야기

이 문단은 그냥 긴 글이에요. 특별한 구조가 없어서 글 본문으로 들어가야 해요. **굵은 글씨**와 [링크](https://example.com)가 살아 있어야 해요.

두 번째 문단도 있어요.

## 문의하기

궁금한 점은 언제든 물어보세요.

[메일 보내기](mailto:hello@example.com)
`;

describe("markdown parsing", () => {
  it("reads frontmatter, callouts, toggles, wiki links and embeds", () => {
    const { meta, blocks } = parseMarkdown(`---\ntitle: 테스트\ntags: [a, b]\n---\n> [!WARNING] 조심\n> 뜨거워요\n\n> [!faq]- 질문?\n> 답이에요\n\n[[다른 페이지|여기]]\n\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n\n<details><summary>더 보기</summary>\n\n숨은 글\n\n</details>\n\n<aside>\n💡 노션 콜아웃\n</aside>`);
    expect(meta).toMatchObject({ title: "테스트", tags: "a, b" });
    expect(blocks.map(b => b.type)).toEqual(["callout", "toggle", "page", "embed", "toggle", "callout"]);
    expect(blocks[0]).toMatchObject({ tone: "warning", title: "조심", text: "뜨거워요" });
    expect(blocks[2]).toMatchObject({ ref: "다른 페이지.md", title: "여기" });
    expect(blocks[5]).toMatchObject({ icon: "💡", text: "노션 콜아웃" });
  });
  it("round-trips through Markdown for prose", () => {
    const { blocks } = parseMarkdown("## 제목\n\n- [x] 끝\n- [ ] 할 일\n\n> 인용\n>\n> — 누군가\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    const md = toMarkdown(blocks);
    expect(md).toContain("- [x] 끝");
    expect(md).toContain("> — 누군가");
    expect(parseMarkdown(md).blocks.map(b => b.type)).toEqual(blocks.map(b => b.type));
  });
});

describe("rules: sections become blocks", () => {
  const source = readSingle(landing);
  const page = source.pages[source.root];
  const { sections, intro } = cutPage(page);
  const top = (title: string) => { const s = sections.find(x => x.title === title)!; return candidatesFor(s, { position: s.index, total: sections.length })[0].kind; };
  it("cuts at H2 and keeps the intro for the hero", () => {
    expect(page.title).toBe("사과농장 스튜디오");
    expect(intro.length).toBeGreaterThan(0);
    expect(sections.map(s => s.title)).toContain("우리가 하는 일");
  });
  it.each([["우리가 하는 일", "cards"], ["숫자로 보는 우리", "stats"], ["진행 과정", "steps"], ["자주 묻는 질문", "faq"], ["고객 후기", "reviews"], ["연혁", "steps"], ["요금", "pricing"], ["이야기", "prose"], ["문의하기", "cta"]])("%s → %s", (title, kind) => {
    expect(top(title)).toBe(kind);
  });
});

describe("site build", () => {
  it("builds valid pages with a shared header, hero, links and anchors", () => {
    const site = buildSite(readSingle(landing));
    expect(validSiteDocument(site)).toBe(true);
    const home = site.pages[0];
    expect(home.path).toBe("/");
    const kinds = home.layout.nodes.map(n => n.kind);
    expect(kinds[0]).toBe("header");
    expect(kinds).toContain("hero");
    expect(kinds.at(-1)).toBe("footer");
    const hero = home.layout.nodes.find(n => n.kind === "hero")!;
    expect(hero.hero?.title).toBe("사과농장 스튜디오");
    expect(hero.links?.primary).toBe("https://example.com/contact");
    // One-page site: the menu scrolls to sections.
    const header = home.layout.nodes[0];
    expect(header.header?.items.map(i => i.label)).toContain("우리가 하는 일");
    expect(Object.values(header.links ?? {})).toContain("#우리가-하는-일");
    const faq = home.layout.nodes.find(n => n.kind === "faq")!;
    expect((faq.block?.items as { q: string }[])[0].q).toBe("기간은 얼마나 걸리나요?");
    const cta = home.layout.nodes.find(n => n.kind === "cta")!;
    expect(cta.links?.primary).toBe("mailto:hello@example.com");
    const prose = home.layout.nodes.find(n => n.kind === "prose")!;
    expect(prose.block?.md).toContain("**굵은 글씨**");
  });

  it("turns a folder into pages with paths, a menu, doc pages and a database", () => {
    const files = [
      { path: "site/index.md", text: "# 우리 회사\n\n소개 문장.\n\n## 서비스\n\n### 하나\n설명\n\n### 둘\n설명" },
      { path: "site/01-about.md", text: "---\nnav: 회사 소개\n---\n# 회사 소개\n\n## 인사말\n\n안녕하세요.\n\n## 비전\n\n더 나은 내일.\n\n## 연락처\n\n[메일](mailto:a@b.c)" },
      { path: "site/02-guide/index.md", text: "# 가이드\n\n## 시작\n\n글.\n\n## 설치\n\n```bash\nnpm i\n```\n\n## 사용\n\n글.\n\n[설치 문서](./install.md)" },
      { path: "site/02-guide/install.md", text: "# 설치하기\n\n## 준비\n\n글 [홈](../index.md)\n\n## 순서\n\n글" },
      { path: "site/news.md", text: "# 소식\n\n[게시판](news%201234567890abcdef1234567890abcdef.csv)" },
      { path: "site/news 1234567890abcdef1234567890abcdef.csv", text: "이름,날짜,분류\n첫 소식,2026-11-01,공지\n둘째 소식,2026-11-20,이벤트" },
      { path: "site/news 1234567890abcdef1234567890abcdef/첫 소식 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.md", text: "# 첫 소식\n\n날짜: 2026-11-01\n분류: 공지\n\n본문이에요." },
    ];
    const source = readBundle(files, { label: "테스트" });
    const site = buildSite(source);
    expect(validSiteDocument(site)).toBe(true);
    const byPath = Object.fromEntries(site.pages.map(p => [p.path, p]));
    expect(Object.keys(byPath)).toEqual(expect.arrayContaining(["/", "/회사-소개", "/가이드", "/가이드/설치하기", "/소식"]));
    const header = byPath["/"].layout.nodes[0];
    expect(header.header?.items.map(i => i.label)).toEqual(["회사 소개", "가이드", "소식"]);
    expect(header.links?.["menu:1"]).toBe("/가이드");
    const install = byPath["/가이드/설치하기"];
    expect(install.kind).toBe("doc");
    const doc = install.layout.nodes.find(n => n.kind === "docpage")!;
    expect(doc.block?.md).toContain("](/)");
    expect(doc.links?.["nav:0"]).toBe("/가이드");
    const news = byPath["/소식"];
    const board = news.layout.nodes.find(n => n.kind === "board")!;
    expect((board.block?.items as { title: string; date: string }[])[0]).toMatchObject({ title: "첫 소식", date: "2026.11.01" });
    const row = site.pages.find(p => p.title === "첫 소식")!;
    expect(row.kind).toBe("detail");
    expect(board.links?.["items:0"]).toBe(row.path);
    // Every page shares the same header copy.
    expect(new Set(site.pages.map(p => JSON.stringify(p.layout.nodes[0].header)))).toHaveProperty("size", 1);
  });

  it("reads Notion API blocks", () => {
    const rich = (t: string, extra: object = {}) => [{ type: "text", plain_text: t, annotations: {}, ...extra }];
    const root = { id: "11111111-1111-1111-1111-111111111111", page: { properties: { title: { type: "title", title: rich("노션 홈") } }, icon: { type: "emoji", emoji: "🍎" } }, databases: {},
      blocks: [
        { id: "a", type: "paragraph", paragraph: { rich_text: rich("첫 문단") } },
        { id: "b", type: "heading_2", heading_2: { rich_text: rich("자주 묻는 질문") } },
        { id: "c", type: "toggle", toggle: { rich_text: rich("무료인가요?") }, children: [{ id: "d", type: "paragraph", paragraph: { rich_text: rich("네") } }] },
        { id: "e", type: "toggle", toggle: { rich_text: rich("환불돼요?") }, children: [{ id: "f", type: "paragraph", paragraph: { rich_text: rich("7일 안에요") } }] },
        { id: "g", type: "child_page", child_page: { title: "하위" } },
      ] };
    const child = { id: "g", page: { properties: { title: { type: "title", title: rich("하위") } } }, databases: {}, blocks: [{ id: "h", type: "bulleted_list_item", bulleted_list_item: { rich_text: rich("굵게", { annotations: { bold: true } }) } }] };
    const source = notionToSource([root, child], root.id);
    expect(source.pages[source.root].children).toEqual(["g"]);
    const site = buildSite(source);
    expect(validSiteDocument(site)).toBe(true);
    expect(site.pages.map(p => p.path)).toEqual(["/", "/하위"]);
    expect(site.pages[0].layout.nodes.some(n => n.kind === "faq")).toBe(true);
    expect(notionPageId("https://www.notion.so/team/My-Page-0123456789abcdef0123456789abcdef?pvs=4")).toBe("01234567-89ab-cdef-0123-456789abcdef");
  });
});

describe("sync merge keeps the person's design", () => {
  it("keeps styles and chosen shapes, replaces words", () => {
    const first = buildSite(readSingle(landing));
    const home = first.pages[0];
    const cards = home.layout.nodes.find(n => n.kind === "cards")!;
    // The person restyles the cards and redraws the FAQ as tabs.
    const faq = home.layout.nodes.find(n => n.kind === "faq")!;
    const asTabs = rebuildSection(readSingle(landing), faq.src!.id, "prose")!;
    expect(sectionCandidates(readSingle(landing), faq.src!.id).map(c => c.kind)).toContain("faq");
    const edited = { ...first, pages: [{ ...home, layout: { ...home.layout, nodes: home.layout.nodes.map(n => n.id === cards.id ? { ...n, cards: { ...n.cards!, variant: "slider" as const, columns: 2 } } : n.id === faq.id ? { ...asTabs, id: faq.id } : n) } }] };
    const next = buildSite(readSingle(landing.replace("로고와 브랜드 가이드를 만들어요.", "로고를 새로 만들어요.")), { overrides: { [faq.src!.id]: "prose" } });
    const merged = mergeSite(edited, next);
    const page = merged.pages[0];
    const c = page.layout.nodes.find(n => n.src?.id === cards.src!.id)!;
    expect(c.id).toBe(cards.id);
    expect(c.cards?.variant).toBe("slider");
    expect(c.cards?.items[0].text).toBe("로고를 새로 만들어요.");
    expect(page.layout.nodes.find(n => n.src?.id === faq.src!.id)?.kind).toBe("prose");
    expect(validSiteDocument(merged)).toBe(true);
  });
});

describe("sync keeps hand-made pages in the menu", () => {
  it("re-adds the menu item of a page made in the builder", async () => {
    const { addPage, syncNavMenu } = await import("@/lib/site");
    const first = buildSite(readSingle(landing));
    const { site: withPage, page } = addPage(first, first.pages[0].id, first.pages[0].layout);
    const shown = syncNavMenu({ ...withPage, pages: withPage.pages.map(p => p.id === page.id ? { ...p, nav: true, title: "꽃 이야기" } : p) }, page.id);
    expect(shown.pages[0].layout.nodes[0].header?.items.at(-1)?.label).toBe("꽃 이야기");
    const merged = mergeSite(shown, buildSite(readSingle(`${landing}
## 새 구역

글`)));
    const header = merged.pages[0].layout.nodes[0];
    expect(header.header?.items.map(i => i.label)).toContain("꽃 이야기");
    const at = header.header!.items.findIndex(i => i.label === "꽃 이야기");
    expect(header.links?.[`menu:${at}`]).toBe(page.path);
    expect(header.header!.items.length).toBeLessThanOrEqual(8);
    expect(validSiteDocument(merged)).toBe(true);
  });
});

describe("site helpers", () => {
  it("computes relative links for exported folders", () => {
    expect(relativeHref("/", "/about")).toBe("about/index.html");
    expect(relativeHref("/guide/install", "/guide")).toBe("../index.html");
    expect(relativeHref("/guide/install", "/#faq")).toBe("../../index.html#faq");
    expect(relativeHref("/a", "https://x.y")).toBe("https://x.y");
  });
  it("shares header edits across pages", () => {
    const site = buildSite(readBundle([{ path: "index.md", text: "# 홈\n\n글" }, { path: "b.md", text: "# 비\n\n글" }]));
    const [a] = site.pages;
    const header = a.layout.nodes[0];
    const edited = { ...site, pages: site.pages.map(p => p.id === a.id ? { ...p, layout: { ...p.layout, nodes: [{ ...header, header: { ...header.header!, logoText: "새 이름" } }, ...p.layout.nodes.slice(1)] } } : p) };
    const shared = shareChrome(edited, a.id);
    expect(shared.pages[1].layout.nodes[0].header?.logoText).toBe("새 이름");
    expect(shared.pages[1].layout.nodes[0].id).toBe(site.pages[1].layout.nodes[0].id);
    expect(shared.pages.every(p => validLayoutDocument(p.layout))).toBe(true);
  });
});

describe("export links", () => {
  it("wraps linked parts, turns Markdown links into anchors and prefixes phone ids", async () => {
    const { JSDOM } = await import("jsdom");
    const { applyLinks } = await import("@/lib/html-export");
    const dom = new JSDOM(`<div id="root"><section data-id="a"><span data-edit="primary"><span class="bk-btn">시작</span></span><div class="mdv"><h2 id="intro">소개</h2><span class="mdv-a" data-href="/guide">가이드</span><span class="mdv-a" data-href="javascript:x">나쁜</span></div></section><div data-id="h"><ul class="hd-nav"><li><span>메뉴</span></li></ul></div></div>`);
    const root = dom.window.document.getElementById("root") as unknown as HTMLElement;
    const nodes: { id: string; kind: string; anchor?: string; links?: Record<string, string>; children: never[] }[] = [{ id: "a", kind: "prose", anchor: "faq", links: { primary: "/about" }, children: [] }, { id: "h", kind: "header", links: { "menu:0": "#faq" }, children: [] }];
    applyLinks(root, nodes, href => relativeHref("/", href), "m-");
    expect(root.querySelector("section")?.id).toBe("m-faq");
    expect(root.querySelector(".bk-btn")?.parentElement?.getAttribute("href")).toBe("about/index.html");
    expect(root.querySelector("a.mdv-a")?.getAttribute("href")).toBe("guide/index.html");
    expect(root.querySelectorAll("a.mdv-a")).toHaveLength(1);
    expect(root.querySelector(".hd-nav a")?.getAttribute("href")).toBe("#m-faq");
    expect(root.querySelector("h2")?.id).toBe("m-intro");
  });
});

describe("README-style documents", () => {
  it("takes an HTML <h1> after a logo as the title and keeps the logo", () => {
    const s = readSingle('<div align="center">\n  <a href="https://x"><img alt="Logo" src="https://x/logo.png" height="128"></a>\n  <h1>Next.js</h1>\n</div>\n\n## Getting Started\n\nText.');
    expect(s.pages[s.root].title).toBe("Next.js");
    expect(s.pages[s.root].blocks[0]).toMatchObject({ type: "image", src: "https://x/logo.png" });
  });
});
