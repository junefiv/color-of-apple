import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanCopy, COPY_JSON_SCHEMA, copyBody, CopyResult, LAYOUT_JSON_SCHEMA, layoutBody, LayoutResult, openRouterModels, readOpenRouterAnswer, refineOptions, refineRequest } from "@/lib/doc/refine";
import { readSingle } from "@/lib/doc/bundle";

vi.mock("@/lib/billing/server/http", () => ({ requireBillingUser: vi.fn(async () => ({ uid: "u1", email: "a@b.c" })) }));

const layout = { sections: [{ sid: "s1", kind: "faq", reason: "질문과 답이에요" }] };
const copy = { pages: [{ ref: "index.md", eyebrow: "동네 꽃집", summary: "골목의 작은 꽃집이에요.", highlight: "꽃집" }], description: "동네 꽃집 소개" };
const reply = (value: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }] }), { status: 200 });
const source = readSingle("# 꽃집\n\n동네 꽃집이에요.\n\n## 자주 묻는 질문\n\n### 배송돼요?\n네.\n\n### 당일 되나요?\n네.\n\n## 오시는 길\n\n주소: 서울 마포구 와우산로 00");

type Obj = { properties: Record<string, { items?: Obj }>; required: string[]; additionalProperties: boolean };
const objectsOf = (schema: object): Obj[] => { const root = schema as Obj; return [root, ...Object.values(root.properties).flatMap(p => p.items ? [p.items] : [])]; };

describe("split passes", () => {
  it("defaults layout to GPT-6 Luna and copy to Claude Haiku 5.5, with overrides", () => {
    expect(openRouterModels({})).toEqual({ layout: "openai/gpt-6-luna", copy: "anthropic/claude-haiku-5.5" });
    expect(openRouterModels({ OPENROUTER_MODEL: "x/one" })).toEqual({ layout: "x/one", copy: "x/one" });
    expect(openRouterModels({ OPENROUTER_MODEL: "x/one", OPENROUTER_COPY_MODEL: "y/copy" })).toEqual({ layout: "x/one", copy: "y/copy" });
  });
  it("gives each pass only what it needs, under a strict schema", () => {
    const request = refineRequest(source);
    const l = layoutBody("openai/gpt-6-luna", request), c = copyBody("anthropic/claude-haiku-5.5", request);
    expect(l.provider).toEqual({ require_parameters: true });
    expect(l.response_format.json_schema.schema).toBe(LAYOUT_JSON_SCHEMA);
    expect(c.response_format.json_schema.schema).toBe(COPY_JSON_SCHEMA);
    expect(l.messages[1].content).toContain("candidates");
    expect(c.messages[1].content).not.toContain("candidates");
    expect(c.messages[1].content).toContain("자주 묻는 질문");
    expect(c.messages[0].content).toContain("해요체");
    for (const o of [...objectsOf(LAYOUT_JSON_SCHEMA), ...objectsOf(COPY_JSON_SCHEMA)]) { expect(o.additionalProperties).toBe(false); expect(o.required).toEqual(Object.keys(o.properties)); }
  });
  it("reads answers by shape, including fenced or split content", () => {
    expect(readOpenRouterAnswer({ choices: [{ message: { content: JSON.stringify(layout) } }] }, LayoutResult)).toEqual(layout);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: "```json\n" + JSON.stringify(copy) + "\n```" } }] }, CopyResult)).toEqual(copy);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: [{ type: "text", text: JSON.stringify(copy) }] } }] }, CopyResult)).toEqual(copy);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: JSON.stringify(copy) } }] }, LayoutResult)).toBeNull();
    expect(readOpenRouterAnswer({ choices: [] }, CopyResult)).toBeNull();
  });
  it("cleans copy leftovers seen in testing", () => {
    expect(cleanCopy("계절 꽃으로 다발을 만드는 꽃집이에요.](예약 문의 가능)", 200)).toBe("계절 꽃으로 다발을 만드는 꽃집이에요.");
    expect(cleanCopy("작은 팀의 스튜디오. 상담 가능. (120자)", 200)).toBe("작은 팀의 스튜디오. 상담 가능.");
    expect(cleanCopy("**[모퉁이 꽃집](https://x)** 소개", 200)).toBe("모퉁이 꽃집 소개");
    expect(cleanCopy("아주 긴 문장이 여기에 계속 이어지고 있어요", 12)).toBe("아주 긴 문장이");
  });
  it("keeps only kinds the rules offered", () => {
    const request = refineRequest(source);
    const sid = request.pages[0].sections[0].sid;
    expect(refineOptions(request, { sections: [{ sid, kind: "faq", reason: "" }, { sid: "nope", kind: "faq", reason: "" }], pages: [], description: "" }).suggested).toEqual({ [sid]: "faq" });
    expect(refineOptions(request, { sections: [{ sid, kind: "landing", reason: "" }], pages: [], description: "" }).suggested).toEqual({});
  });
});

describe("refine route with OpenRouter", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubEnv("OPENROUTER_API_KEY", "or-test-key"); vi.stubEnv("OPENROUTER_MODEL", ""); vi.stubEnv("OPENROUTER_LAYOUT_MODEL", ""); vi.stubEnv("OPENROUTER_COPY_MODEL", ""); vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const call = async (pages = refineRequest(source).pages) => {
    const { POST } = await import("@/app/api/doc-to-web/refine/route");
    return POST(new Request("http://x/api/doc-to-web/refine", { method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify({ site: "꽃집", pages }) }));
  };
  const modelOf = (i: number) => JSON.parse(fetchMock.mock.calls[i][1].body).model as string;
  it("runs both passes on their models and merges the answers", async () => {
    fetchMock.mockImplementation(async (_url: string, init: { body: string }) => JSON.parse(init.body).model === "openai/gpt-6-luna" ? reply(layout) : reply(copy));
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: { ...layout, ...copy }, partial: false });
    expect([modelOf(0), modelOf(1)].sort()).toEqual(["anthropic/claude-haiku-5.5", "openai/gpt-6-luna"]);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer or-test-key");
  });
  it("keeps the copy when the layout pass fails", async () => {
    fetchMock.mockImplementation(async (_url: string, init: { body: string }) => JSON.parse(init.body).model === "openai/gpt-6-luna" ? new Response("{}", { status: 500 }) : reply(copy));
    expect(await (await call()).json()).toEqual({ result: { sections: [], ...copy }, partial: true });
  });
  it("skips the layout pass when no section has a choice", async () => {
    fetchMock.mockImplementation(async () => reply(copy));
    await call([{ ref: "a", title: "글", kind: "doc", intro: "본문", outline: ["준비"], sections: [] }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(modelOf(0)).toBe("anthropic/claude-haiku-5.5");
  });
  it("reports missing credits as unavailable, and both passes failing as failed", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 402 }));
    expect((await call()).status).toBe(503);
    fetchMock.mockReset(); fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    expect((await (await call()).json()).error).toBe("ai_failed");
  });
});

describe("point on the words that matter", () => {
  it("keeps only a highlight copied from the title, and not the whole title", () => {
    const request = refineRequest(readSingle(["# 모퉁이 꽃집", "", "동네 꽃집이에요.", "", "## 자주 묻는 질문", "", "### 배송돼요?", "네.", "", "### 당일 되나요?", "네."].join(String.fromCharCode(10))));
    const pick = (highlight: string) => refineOptions(request, { sections: [], pages: [{ ref: request.pages[0].ref, eyebrow: "", summary: "", highlight }], description: "" }).copy?.[request.pages[0].ref]?.highlight;
    expect(pick("꽃집")).toBe("꽃집");
    expect(pick("꽃가게")).toBe("");
    expect(pick(request.pages[0].title)).toBe("");
  });
});
