// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildSite } from "@/lib/doc/build";
import { readSingle } from "@/lib/doc/bundle";
import Defuddle from "defuddle";
import { htmlToMarkdown, skillSummary } from "@/lib/doc/client";
import { adoptPages, sameAddress, validSiteDocument } from "@/lib/site";

describe("links brought into the site", () => {
  it("turns a web page's main content into Markdown with absolute links", () => {
    const md = htmlToMarkdown(`<html><head><title>Guide · Docs</title><meta name="description" content="How to start."></head><body><nav>menu</nav><main><h1>Guide</h1><h2>Install</h2><p>Run <code>npm i</code> then read <a href="/api">the API</a>.</p><img src="img/a.png" alt="A"><script>x()</script></main><footer>©</footer></body></html>`, "https://docs.example.com/guide/");
    expect(md.startsWith(["---", 'description: "How to start."', "---", "", "# Guide"].join(String.fromCharCode(10)))).toBe(true);
    expect(md).toContain("## Install");
    expect(md).toContain("[the API](https://docs.example.com/api)");
    expect(md).toContain("![A](https://docs.example.com/guide/img/a.png)");
    expect(md).not.toContain("menu");
    expect(md).not.toContain("x()");
  });
  it("keeps only the article of a page with sidebars and share buttons, even where Defuddle cannot run its selectors", () => {
    const para = (t: string) => `<p>${t} ${"This paragraph explains the product in plain words for visitors. ".repeat(3)}</p>`;
    const html = `<html><head><title>Bloom · Studio</title><meta property="og:image" content="/cover.jpg"><meta name="description" content="Seasonal flowers."></head><body>
      <header><a href="/">Bloom</a><nav><a href="/a">Shop</a><a href="/b">Blog</a></nav></header>
      <div class="layout"><aside class="sidebar"><h3>Popular posts</h3><ul><li><a href="/p1">Popular one</a></li></ul></aside>
      <article><h1>Spring bouquets</h1>${para("Intro")}<h2>How we pick</h2>${para("Picking")}<h2>Delivery</h2>${para("Delivery")}
      <div class="share-buttons"><a href="https://twitter.com/share">Share on X</a></div></article></div>
      <div class="newsletter-signup">Subscribe to our newsletter</div><footer>© Bloom</footer></body></html>`;
    const md = htmlToMarkdown(html, "https://bloom.example.com/posts/spring", Defuddle as never);
    expect(md).toContain("# Spring bouquets");
    expect(md).toContain("## How we pick");
    expect(md).toContain('image: "https://bloom.example.com/cover.jpg"');
    expect(md).not.toContain("Popular one");
    expect(md).not.toContain("Shop");
    expect(md).not.toContain("© Bloom");
    expect(md).not.toContain("Share on X");
    expect(md).not.toContain("newsletter");
  });
  it("keeps what an agent skill does, not when the agent should use it", () => {
    expect(skillSummary("HyperFrames CLI tool — init, lint, render. Use when scaffolding a project, linting, validating.")).toBe("HyperFrames CLI tool — init, lint, render");
    expect(skillSummary("Plain description.")).toBe("Plain description.");
  });
  it("adopts the built pages under a new path, in this site's chrome, and rewires links to them", () => {
    const site = buildSite(readSingle("# Home\n\nHi.\n\n## Related\n\n- [Guide](https://docs.example.com/guide)\n- [Other](https://x.y/z)"));
    const built = buildSite(readSingle("# Guide\n\nStart here.\n\n## Install\n\nnpm i\n\n## Use\n\n[Back home](/)"));
    const header = site.pages[0].layout.nodes[0];
    const { site: next, page } = adoptPages(site, built, "https://docs.example.com/guide", site.pages[0].layout);
    expect(validSiteDocument(next)).toBe(true);
    expect(page.path).toBe("/guide");
    expect(page.origin).toBe("https://docs.example.com/guide");
    expect(page.nav).toBe(false);
    // The new page wears this site's header.
    expect(page.layout.nodes[0].header?.logoText).toBe(header.header?.logoText);
    expect(page.layout.nodes[0].id).not.toBe(header.id);
    // Links inside the adopted pages stay inside them; the old link now opens the new page.
    expect(page.layout.nodes.find(n => n.kind === "cta")?.links?.primary).toBe("/guide");
    const related = next.pages[0].layout.nodes.find(n => n.name === "Related")!;
    expect(Object.values(related.links ?? {})).toContain("/guide");
    expect(Object.values(related.links ?? {})).toContain("https://x.y/z");
    // A second page with the same title gets its own path.
    expect(adoptPages(next, built, "https://other.example.com/guide", site.pages[0].layout).page.path).toBe("/guide-2");
  });
  it("compares addresses without scheme, www, trailing slash, query or hash", () => {
    expect(sameAddress("https://www.GitHub.com/o/r/", "http://github.com/o/r#readme")).toBe(true);
    expect(sameAddress("https://github.com/o/r", "https://github.com/o/r2")).toBe(false);
  });
});
