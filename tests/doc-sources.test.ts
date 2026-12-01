import { describe, expect, it } from "vitest";
import { checkAddress, notDocument, readableEnough } from "@/lib/doc/sources";
import { fetchPublicNotionSource } from "@/lib/doc/notion-public";

describe("source badges take only addresses they can read", () => {
  it("turns away video, social, map and shop addresses with a reason", () => {
    for (const bad of ["https://www.youtube.com/@supersized_lab", "https://instagram.com/x", "https://map.naver.com/p/1", "https://www.coupang.com/vp/1", "https://x.com/someone"]) {
      const result = checkAddress("web", bad);
      expect(result?.ok).toBe(false);
      expect(result && !result.ok && result.reason).toMatch(/만들 수 없어요/);
    }
    expect(notDocument("m.youtube.com")).toBe("영상 서비스");
    expect(notDocument("velog.io")).toBe("");
  });
  it("accepts a bare id on the blog badges", () => {
    expect(checkAddress("velog", "@june")).toEqual({ ok: true, url: "https://velog.io/@june" });
    expect(checkAddress("devto", "ben")).toEqual({ ok: true, url: "https://dev.to/ben" });
  });
  it("moves an address to the badge it belongs to", () => {
    expect(checkAddress("web", "https://github.com/o/r")).toEqual({ ok: true, url: "https://github.com/o/r", switchTo: "github" });
    expect(checkAddress("web", "velog.io/@june")).toMatchObject({ ok: true, switchTo: "velog" });
    expect(checkAddress("github", "https://x.notion.site/Page-067dd719a912471ea9a3ac10710e7fdf")).toMatchObject({ ok: true, switchTo: "notion" });
  });
  it("checks each platform's own address form", () => {
    expect(checkAddress("notion", "https://www.notion.so/no-id-here")?.ok).toBe(false);
    expect(checkAddress("github", "https://github.com/onlyowner")?.ok).toBe(false);
    expect(checkAddress("velog", "https://velog.io/tags")?.ok).toBe(false);
    expect(checkAddress("web", "http://localhost:3000")?.ok).toBe(false);
    expect(checkAddress("web", "not a url at all")?.ok).toBe(false);
    expect(checkAddress("web", "brand.co.kr")).toEqual({ ok: true, url: "https://brand.co.kr/" });
  });
  it("wants real writing before the build button lights up", () => {
    expect(readableEnough("# Channel\n\n[Home](/) [Videos](/v)").ok).toBe(false);
    expect(readableEnough(`# Studio\n\n${"We make useful things for people in Seoul. ".repeat(5)}`).ok).toBe(true);
  });
});

// Notion's page loader answers, as recorded from a public page (trimmed to what the reader uses).
const ROOT = "067dd719-a912-471e-a9a3-ac10710e7fdf", CHILD = "0be6efce-9daf-4268-8f65-c76b89f8eb27", DB = "6d886ca8-7ab9-4c21-a16e-3b82b43a57fb", ROW = "11111111-2222-3333-4444-555555555555";
const rec = (value: object) => ({ value: { value, role: "reader" } });
const pages: Record<string, object> = {
  [ROOT]: {
    [ROOT]: rec({ id: ROOT, type: "page", properties: { title: [["Studio Notes"]] }, format: { page_icon: "🌿", page_cover: "/images/page-cover/solid_yellow.png" }, content: ["b1", "b2", "b3", "b4", "b5", "b6", CHILD, DB] }),
    b1: rec({ id: "b1", type: "text", properties: { title: [["We make "], ["calm", [["b"]]], [" tools. See "], ["docs", [["a", "https://ex.com/docs"]]], ["."]] } }),
    b2: rec({ id: "b2", type: "sub_header", properties: { title: [["What we do"]] } }),
    b3: rec({ id: "b3", type: "bulleted_list", properties: { title: [["Design"]] } }),
    b4: rec({ id: "b4", type: "bulleted_list", properties: { title: [["Code"]] } }),
    b5: rec({ id: "b5", type: "image", properties: { source: [["https://s3-us-west-2.amazonaws.com/secure.notion-static.com/a/b.png"]] }, format: { display_source: "https://s3-us-west-2.amazonaws.com/secure.notion-static.com/a/b.png" } }),
    b6: rec({ id: "b6", type: "callout", properties: { title: [["Open on weekdays"]] }, format: { page_icon: "💡", block_color: "yellow_background" } }),
    [CHILD]: rec({ id: CHILD, type: "page", properties: { title: [["About us"]] } }),
    [DB]: rec({ id: DB, type: "collection_view", collection_id: "c1", view_ids: ["v1"] }),
  },
  [CHILD]: { [CHILD]: rec({ id: CHILD, type: "page", properties: { title: [["About us"]] }, content: ["c1b"] }), c1b: rec({ id: "c1b", type: "text", properties: { title: [["A small studio."]] } }) },
  [ROW]: { [ROW]: rec({ id: ROW, type: "page", properties: { title: [["Spring launch"]], "d:x": [["‣", [["d", { start_date: "2026-03-01" }]]]] }, content: [] }) },
};
const fakeNotion = async (url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body));
  const json = (data: object) => new Response(JSON.stringify(data), { status: 200 });
  if (url.endsWith("/loadPageChunk")) {
    const blocks = pages[body.pageId];
    return blocks ? json({ recordMap: { block: blocks, collection: { c1: rec({ id: "c1", name: [["Events"]], schema: { title: { name: "Name", type: "title" }, "d:x": { name: "When", type: "date" } } }) } }, cursor: { stack: [] } }) : new Response("{}", { status: 400 });
  }
  if (url.includes("/queryCollection")) return json({ result: { reducerResults: { collection_group_results: { blockIds: [ROW] } } }, recordMap: { block: pages[ROW] } });
  return json({ recordMap: {} });
};

describe("public Notion pages", () => {
  it("reads a page published to the web without a token, in the token reader's shape", async () => {
    const source = await fetchPublicNotionSource(`https://x.notion.site/Studio-Notes-${ROOT.replace(/-/g, "")}`, fakeNotion);
    const root = source.pages[source.root];
    expect(root.title).toBe("Studio Notes");
    expect(root.icon).toBe("🌿");
    expect(root.cover).toBe("https://www.notion.so/images/page-cover/solid_yellow.png");
    const para = root.blocks.find(b => b.type === "paragraph");
    expect(para && para.type === "paragraph" && para.md).toBe("We make **calm** tools. See [docs](https://ex.com/docs).");
    expect(root.blocks.find(b => b.type === "heading")).toMatchObject({ depth: 2, text: "What we do" });
    expect(root.blocks.find(b => b.type === "list")).toMatchObject({ items: [{ text: "Design" }, { text: "Code" }] });
    const image = root.blocks.find(b => b.type === "image");
    expect(image && image.type === "image" && image.src).toMatch(/^https:\/\/www\.notion\.so\/image\/https%3A.*table=block&id=b5/);
    expect(root.blocks.find(b => b.type === "callout")).toMatchObject({ icon: "💡", text: "Open on weekdays" });
    const db = root.blocks.find(b => b.type === "database");
    expect(db).toMatchObject({ title: "Events", rows: [{ title: "Spring launch", props: { When: "2026-03-01" } }] });
    expect(root.children).toEqual([CHILD.replace(/-/g, ""), ROW.replace(/-/g, "")]);
    expect(source.pages[CHILD.replace(/-/g, "")].blocks[0]).toMatchObject({ type: "paragraph", text: "A small studio." });
  });
  it("says a page is not published when Notion will not show it", async () => {
    await expect(fetchPublicNotionSource("https://www.notion.so/0123456789abcdef0123456789abcdef", fakeNotion)).rejects.toThrow("notion_private");
  });
});

describe("ownership before export", () => {
  it("gives a site from an outside address a code, and counts a Notion token as proof", async () => {
    const { newOwnerCode, OWNER_CODE, needsOwnership, ownershipDone, containsCode } = await import("@/lib/doc/ownership");
    const code = newOwnerCode();
    expect(code).toMatch(OWNER_CODE);
    expect(newOwnerCode()).not.toBe(code);
    expect(needsOwnership({ kind: "url", url: "https://velog.io/@a" })).toBe(true);
    expect(needsOwnership({ kind: "markdown" })).toBe(false);
    expect(ownershipDone({ kind: "github", url: "https://github.com/o/r", owner: { code } })).toBe(false);
    expect(ownershipDone({ kind: "github", url: "https://github.com/o/r", owner: { code, verifiedAt: 1 } })).toBe(true);
    expect(containsCode(`# Repo\n<!-- ${code} -->`, code)).toBe(true);
    expect(containsCode("# Repo", code)).toBe(false);
    expect(containsCode("anything", "not-a-code")).toBe(false);
  });
});
