// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { siteFrom } from "@/lib/doc/client";
import { readSingle } from "@/lib/doc/bundle";
import { OWNER_CODE } from "@/lib/doc/ownership";

describe("site ownership codes", () => {
  const source = readSingle("# Home\n\nHello there, this is a page.");
  it("asks a site read from an address to be checked, and not a pasted one", () => {
    const fromUrl = siteFrom({ source, images: new Map(), origin: { kind: "url", label: "x", url: "https://ex.com/" } });
    expect(fromUrl.source?.owner?.code).toMatch(OWNER_CODE);
    expect(fromUrl.source?.owner?.verifiedAt).toBeUndefined();
    const pasted = siteFrom({ source, images: new Map(), origin: { kind: "markdown", label: "x", text: "# Home" } });
    expect(pasted.source?.owner).toBeUndefined();
  });
  it("counts a Notion page read with a token as the owner's", () => {
    const withToken = siteFrom({ source, images: new Map(), origin: { kind: "notion", label: "x", url: "https://notion.so/a", token: "ntn_x" } });
    expect(withToken.source?.owner?.via).toBe("token");
    expect(withToken.source?.owner?.verifiedAt).toBeGreaterThan(0);
    const publicNotion = siteFrom({ source, images: new Map(), origin: { kind: "notion", label: "x", url: "https://notion.so/a", token: "" } });
    expect(publicNotion.source?.owner?.verifiedAt).toBeUndefined();
  });
});
