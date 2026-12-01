// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildSite } from "@/lib/doc/build";
import { readSingle } from "@/lib/doc/bundle";
import { htmlToMarkdown } from "@/lib/doc/client";
import { adoptPages, sameAddress, validSiteDocument } from "@/lib/site";

describe("links brought into the site", () => {
  it("turns a web page's main content into Markdown with absolute links", () => {
    const md = htmlToMarkdown(`<html><head><title>Guide · Docs</title><meta name="description" content="How to start."></head><body><nav>menu</nav><main><h1>Guide</h1><h2>Install</h2><p>Run <code>npm i</code> then read <a href="/api">the API</a>.</p><img src="img/a.png" alt="A"><script>x()</script></main><footer>©</footer></body></html>`, "https://docs.example.com/guide/");
    expect(md.startsWith("# Guide")).toBe(true);
    expect(md).toContain("How to start.");
    expect(md).toContain("## Install");
    expect(md).toContain("[the API](https://docs.example.com/api)");
    expect(md).toContain("![A](https://docs.example.com/guide/img/a.png)");
    expect(md).not.toContain("menu");
    expect(md).not.toContain("x()");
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
