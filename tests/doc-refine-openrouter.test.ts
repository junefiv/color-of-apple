import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OPENROUTER_DEFAULT_MODEL, openRouterBody, readOpenRouterAnswer, REFINE_JSON_SCHEMA, refineOptions, refineRequest } from "@/lib/doc/refine";
import { readSingle } from "@/lib/doc/bundle";

vi.mock("@/lib/billing/server/http", () => ({ requireBillingUser: vi.fn(async () => ({ uid: "u1", email: "a@b.c" })) }));

const answer = { sections: [{ sid: "s1", kind: "faq", reason: "질문과 답이에요" }], pages: [{ ref: "index.md", eyebrow: "동네 꽃집", summary: "골목의 작은 꽃집이에요." }], description: "동네 꽃집 소개" };

describe("OpenRouter request", () => {
  it("asks for the strict schema and only providers that honour it", () => {
    const body = openRouterBody(OPENROUTER_DEFAULT_MODEL, "꽃집", []);
    expect(body.model).toBe("anthropic/claude-haiku-5.5");
    expect(body.provider).toEqual({ require_parameters: true });
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages.map(m => m.role)).toEqual(["system", "user"]);
    // Strict mode: every object lists all its keys as required and allows no others.
    type Obj = { properties: Record<string, { items?: Obj }>; required: string[]; additionalProperties: boolean };
    const root = REFINE_JSON_SCHEMA as unknown as Obj;
    const objects = [root, root.properties.sections.items!, root.properties.pages.items!];
    for (const o of objects) { expect(o.additionalProperties).toBe(false); expect(o.required).toEqual(Object.keys(o.properties)); }
  });
  it("reads the JSON answer, including fenced or split content, and rejects other shapes", () => {
    expect(readOpenRouterAnswer({ choices: [{ message: { content: JSON.stringify(answer) } }] })).toEqual(answer);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: "```json\n" + JSON.stringify(answer) + "\n```" } }] })).toEqual(answer);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: [{ type: "text", text: JSON.stringify(answer) }] } }] })).toEqual(answer);
    expect(readOpenRouterAnswer({ choices: [{ message: { content: "{\"sections\": 1}" } }] })).toBeNull();
    expect(readOpenRouterAnswer({ choices: [] })).toBeNull();
  });
  it("keeps only kinds the rules offered", () => {
    const source = readSingle("# 꽃집\n\n소개\n\n## 자주 묻는 질문\n\n### 배송돼요?\n네.\n\n### 당일 되나요?\n네.");
    const request = refineRequest(source);
    const sid = request.pages[0].sections[0].sid;
    const options = refineOptions(request, { sections: [{ sid, kind: "faq", reason: "" }, { sid: "nope", kind: "faq", reason: "" }], pages: [], description: "" });
    expect(options.suggested).toEqual({ [sid]: "faq" });
    expect(refineOptions(request, { sections: [{ sid, kind: "booking", reason: "" }], pages: [], description: "" }).suggested).toEqual({});
  });
});

describe("refine route with OpenRouter", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubEnv("OPENROUTER_API_KEY", "or-test-key"); vi.stubEnv("OPENROUTER_MODEL", ""); vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  const call = async () => {
    const { POST } = await import("@/app/api/doc-to-web/refine/route");
    return POST(new Request("http://x/api/doc-to-web/refine", { method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify({ site: "꽃집", pages: [] }) }));
  };
  it("sends the request with the key and returns the parsed result", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }), { status: 200 }));
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: answer });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer or-test-key");
    expect(JSON.parse(init.body).model).toBe(OPENROUTER_DEFAULT_MODEL);
  });
  it("uses OPENROUTER_MODEL and reports missing credits as unavailable", async () => {
    vi.stubEnv("OPENROUTER_MODEL", "google/gemini-2.5-flash-lite");
    fetchMock.mockResolvedValue(new Response("{}", { status: 402 }));
    const res = await call();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe("google/gemini-2.5-flash-lite");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "ai_unavailable" });
  });
  it("says ai_declined when the answer does not fit", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "죄송해요" } }] }), { status: 200 }));
    expect((await (await call()).json()).error).toBe("ai_declined");
  });
});
