// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { crawlSource, linkFarm, pageKey, scopeFor, SiteCrawl, skipUrl, type CrawlFetch } from "@/lib/doc/crawl";
import { crawlImported, siteFrom } from "@/lib/doc/client";
import { addCrawledPages, sameAddress } from "@/lib/site";
import { parseRobots, rateLimited, robotsAllow, LIMITS } from "@/lib/doc/safe-fetch";
import { platformDoc } from "@/lib/doc/platforms";
import { OUTSIDE_REL } from "@/lib/html-export";

// A small site: home → about, blog; blog → post-1, post-2; post-1 → deep (3 levels down) → deeper.
const SITE: Record<string, string> = {
  "https://ex.com/": "# Ex Studio\n\nWe make things for people who like things.\n\n## Menu\n\n- [About](/about)\n- [Blog](/blog)\n- [Log in](/login)\n- [Elsewhere](https://other.com/x)",
  "https://ex.com/about": "# About\n\nA small studio in Seoul that makes useful things for people.",
  "https://ex.com/blog": "# Blog\n\nNotes from the studio about making things.\n\n- [Post one](/blog/post-1)\n- [Post two](/blog/post-2)\n- [Archive](/2024/05/)",
  "https://ex.com/blog/post-1": "# Post one\n\nThe first post, about how we started the studio.\n\n[Deep](/blog/post-1/deep)",
  "https://ex.com/blog/post-2": "# Post two\n\nThe second post, about the tools we use every day.\n\n[Back to about](https://www.ex.com/about/)",
  "https://ex.com/blog/post-1/deep": "# Deep\n\nA page three links away from the home page of the site.\n\n[Deeper](/blog/post-1/deep/deeper)",
  "https://ex.com/blog/post-1/deep/deeper": "# Deeper\n\nFour links away from home, read in the background only.",
};
const fakeFetch = (log: string[] = [], delay = 0): CrawlFetch => async (url) => {
  log.push(url);
  if (delay) await new Promise(r => setTimeout(r, delay));
  const key = url.replace(/\/$/, "") || url;
  const text = SITE[url] ?? SITE[key] ?? SITE[`${key}/`];
  return text ? { markdown: text, url } : null;
};

describe("crawl rules", () => {
  it("normalizes addresses to one key", () => {
    expect(pageKey("https://www.Ex.com/a/b/?utm_source=x#top")).toBe(pageKey("https://ex.com/a/b"));
    expect(pageKey("https://ex.com/docs/intro.md")).toBe(pageKey("https://ex.com/docs/intro"));
    expect(pageKey("https://ex.com/?p=12")).not.toBe(pageKey("https://ex.com/?p=13"));
  });
  it("stays on the same site, and on a platform with the same author", () => {
    const site = scopeFor("https://ex.com/");
    expect(site(new URL("https://www.ex.com/a"))).toBe(true);
    expect(site(new URL("https://other.com/a"))).toBe(false);
    const velog = scopeFor("https://velog.io/@june");
    expect(velog(new URL("https://velog.io/@june/post"))).toBe(true);
    expect(velog(new URL("https://velog.io/@someone/post"))).toBe(false);
    const devto = scopeFor("https://dev.to/ben");
    expect(devto(new URL("https://dev.to/ben/a-post"))).toBe(true);
    expect(devto(new URL("https://dev.to/t/javascript"))).toBe(false);
  });
  it("skips addresses that hold no content, files and crawler traps", () => {
    for (const bad of ["https://ex.com/login", "https://ex.com/cart", "https://ex.com/tag/news", "https://ex.com/2024/05/", "https://ex.com/a.pdf", "https://ex.com/a/b/a/b/a", `https://ex.com/${"x".repeat(420)}`]) expect(skipUrl(new URL(bad))).toBe(true);
    expect(skipUrl(new URL("https://ex.com/blog/post-1"))).toBe(false);
  });
  it("tells a link farm from a page with a few links", () => {
    const farm = `# Best links\n\n${Array.from({ length: 30 }, (_, i) => `- [cheap thing ${i} best price here](https://spam${i}.com/)`).join("\n")}`;
    expect(linkFarm(farm, "https://ex.com/links")).toBe(true);
    expect(linkFarm(SITE["https://ex.com/blog"], "https://ex.com/blog")).toBe(false);
  });
});

describe("site crawl", () => {
  it("reads two link levels first, the rest in the background, and only inside the site", async () => {
    const log: string[] = [];
    const crawl = new SiteCrawl("https://ex.com/", fakeFetch(log, 5), { concurrency: 2 });
    await crawl.run();
    const fast = crawl.list().map(p => p.depth);
    expect(Math.max(...fast)).toBeLessThanOrEqual(3);
    expect(crawl.list().filter(p => p.depth <= 2)).toHaveLength(5);
    await crawl.done;
    expect(crawl.list().map(p => new URL(p.url).pathname).sort()).toEqual(["/", "/about", "/blog", "/blog/post-1", "/blog/post-1/deep", "/blog/post-1/deep/deeper", "/blog/post-2"]);
    expect(log.some(u => u.includes("other.com") || u.includes("login") || u.includes("2024"))).toBe(false);
    // The same page under another form of its address (www., trailing slash) is read once.
    expect(log.filter(u => u.includes("/about"))).toHaveLength(1);
  });
  it("stops at its page limit and does not follow a link farm's links", async () => {
    const farmSite: CrawlFetch = async (url) => url === "https://farm.com/" ? { markdown: `# Links\n\n${Array.from({ length: 30 }, (_, i) => `- [great deal number ${i} click](https://spam${i}.com/) [more](https://farm.com/p${i})`).join("\n")}`, url } : { markdown: `# Page\n\n${"words ".repeat(20)}`, url };
    const farm = new SiteCrawl("https://farm.com/", farmSite);
    await farm.run(); await farm.done;
    expect(farm.list()).toHaveLength(1);
    const many: CrawlFetch = async (url) => ({ markdown: `# P\n\n${"text ".repeat(20)}\n\n${Array.from({ length: 10 }, (_, i) => `[n${i}](${url.replace(/\/$/, "")}/n${i})`).join(" ")}`, url });
    const capped = new SiteCrawl("https://big.com/", many, { maxPages: 12 });
    await capped.run(); await capped.done;
    expect(capped.size).toBe(12);
  });
  it("reads a clicked page ahead of the queue", async () => {
    const crawl = new SiteCrawl("https://ex.com/", fakeFetch([], 20), { fastDepth: 1, concurrency: 1 });
    await crawl.run();
    const page = await crawl.want("https://ex.com/blog/post-1/deep/deeper");
    expect(page?.url).toBe("https://ex.com/blog/post-1/deep/deeper");
    crawl.stop();
  });
  it("reports why when the start page cannot be read", async () => {
    const crawl = new SiteCrawl("https://none.com/", async () => { throw new Error("not_found"); });
    await crawl.run();
    expect(crawl.root).toBeUndefined();
    expect(crawl.error).toBe("not_found");
  });
});

describe("crawled site", () => {
  it("nests pages under the page they were found from and links them inside the site", async () => {
    const crawl = new SiteCrawl("https://ex.com/", fakeFetch());
    await crawl.run(); await crawl.done;
    const { source } = crawlSource(crawl);
    const ref = (path: string) => crawl.list().find(p => new URL(p.url).pathname === path)!.file;
    expect(source.pages[ref("/blog")].children).toEqual([ref("/blog/post-1"), ref("/blog/post-2")]);
    const site = siteFrom(crawlImported(crawl));
    const blog = site.pages.find(p => p.origin === "https://ex.com/blog")!;
    expect(site.pages.find(p => p.origin === "https://ex.com/blog/post-1")?.parent).toBe(blog.id);
    // The header menu holds the top-level pages; outside links stay outside.
    const header = site.pages[0].layout.nodes.find(n => n.kind === "header")!;
    expect(header.header?.items.map(i => i.label)).toEqual(["About", "Blog"]);
    expect(JSON.stringify(site)).toContain("https://other.com/x");
  });
  it("adds background pages without touching edited pages, and rewires links to them", async () => {
    const crawl = new SiteCrawl("https://ex.com/", fakeFetch(), { fastDepth: 1, fastPages: 3, concurrency: 1 });
    await crawl.run();
    const first = siteFrom(crawlImported(crawl));
    const shown = first.pages.length;
    // The person edits the home page while the rest comes in.
    const edited = { ...first, pages: first.pages.map(p => p.path === "/" ? { ...p, title: "My home" } : p) };
    await crawl.done;
    const { site, added } = addCrawledPages(edited, siteFrom(crawlImported(crawl)));
    expect(added.length).toBe(7 - shown);
    expect(site.pages.find(p => p.path === "/")?.title).toBe("My home");
    expect(site.pages.length).toBe(7);
    const deep = site.pages.find(p => p.origin === "https://ex.com/blog/post-1/deep")!;
    const parent = site.pages.find(p => p.id === deep.parent)!;
    expect(parent.origin).toBe("https://ex.com/blog/post-1");
    // Nothing in the site still points at a page it now holds.
    for (const p of crawl.list()) if (p.depth > 0) expect(JSON.stringify(site.pages.map(x => x.layout))).not.toContain(`](${p.url})`);
    // Every page wears the home page's header.
    expect(added.every(p => p.layout.nodes[0].kind === "header")).toBe(true);
  });
  it("compares .md and encoded forms of an address as the same page", () => {
    expect(sameAddress("https://gitbook.com/docs/start.md", "https://gitbook.com/docs/start")).toBe(true);
    expect(sameAddress("https://velog.io/@a/%ED%95%9C%EA%B8%80", "https://velog.io/@a/한글")).toBe(true);
  });
});

describe("guards", () => {
  it("follows robots.txt for our agent, else for everyone", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /private\nAllow: /private/open\n\nUser-agent: Googlebot\nDisallow: /");
    expect(robotsAllow(rules, "/private/x")).toBe(false);
    expect(robotsAllow(rules, "/private/open/a")).toBe(true);
    expect(robotsAllow(rules, "/blog")).toBe(true);
    expect(robotsAllow(parseRobots("User-agent: DocToWeb\nDisallow: /\n\nUser-agent: *\nAllow: /"), "/a")).toBe(false);
    expect(robotsAllow(parseRobots("User-agent: *\nDisallow: /*.json$"), "/a.json")).toBe(false);
  });
  it("rate-limits one visitor, not everyone", () => {
    const t = 1_000_000;
    let blocked = 0;
    for (let i = 0; i < LIMITS.perBurst + 5; i++) if (rateLimited("visitor-a", t)) blocked++;
    expect(blocked).toBe(5);
    expect(rateLimited("visitor-b", t)).toBe(false);
  });
  it("marks outside links in published sites as nofollow", () => {
    expect(OUTSIDE_REL).toContain("nofollow");
    expect(OUTSIDE_REL).toContain("ugc");
  });
});

describe("platforms", () => {
  const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
  it("reads a dev.to post's Markdown and an author's post list", async () => {
    const get = async (url: string) => url.includes("/api/articles/ben/hello")
      ? json({ title: "Hello", description: "First", cover_image: "https://img/c.png", body_markdown: "---\ntitle: Hello\n---\nBody **text**.", url: "https://dev.to/ben/hello" })
      : json([{ title: "Hello", description: "First", path: "/ben/hello", user: { name: "Ben" } }]);
    const post = await platformDoc(new URL("https://dev.to/ben/hello"), get);
    expect(post?.text).toContain("# Hello");
    expect(post?.text).toContain("Body **text**.");
    expect(post?.text).not.toContain("title: Hello");
    const list = await platformDoc(new URL("https://dev.to/ben"), get);
    expect(list?.text).toContain("- [Hello](https://dev.to/ben/hello) — First");
  });
  it("reads a velog post and profile through its API", async () => {
    const get = async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { variables: { slug?: string } };
      return body.variables.slug ? json({ data: { post: { title: "글", body: "본문", short_description: "요약", thumbnail: null } } })
        : json({ data: { posts: [{ title: "글", url_slug: "한글-글", short_description: "요약" }], user: { profile: { display_name: "준", short_bio: "소개", thumbnail: null } } } });
    };
    expect((await platformDoc(new URL("https://velog.io/@june/%ED%95%9C%EA%B8%80"), get))?.text).toContain("# 글\n\n본문");
    const profile = await platformDoc(new URL("https://velog.io/@june"), get);
    expect(profile?.text).toContain("# 준");
    expect(profile?.text).toContain(`(https://velog.io/@june/${encodeURIComponent("한글-글")})`);
  });
});

describe("agent notes", () => {
  it("drops a docs host's note for AI agents above the title, keeps ordinary quotes", async () => {
    const { stripAgentNote } = await import("@/lib/doc/crawl");
    const page = "> For the complete documentation index, see [llms.txt](https://x.com/llms.txt). Agents can also search.\n\n# Blocks\n\nText.";
    expect(stripAgentNote(page).startsWith("# Blocks")).toBe(true);
    expect(stripAgentNote("> A quote from a customer.\n\n# Title")).toBe("> A quote from a customer.\n\n# Title");
  });
});
