// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { User } from "firebase/auth";
import { AuthContext, type AuthContextValue } from "@/components/auth/auth-provider";
import { ComponentPlayground } from "@/components/preview/library/playground";
import { HOMAGE, htmlToJsx, type HomageId } from "@/components/preview/library/homage";
import { componentSources, generateComponentCode, generateHtmlCode, generatePrompt } from "@/components/preview/library/code";
import { defaultOptions } from "@/components/preview/library/settings";
import { useMatchuStore } from "@/lib/store";

const ids = Object.keys(HOMAGE) as HomageId[];
let host: HTMLDivElement;
let root: Root;
const originalGetContext = HTMLCanvasElement.prototype.getContext;
beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = () => null;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  useMatchuStore.setState({ locale: "ko" });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); HTMLCanvasElement.prototype.getContext = originalGetContext; vi.unstubAllGlobals(); });
const auth: AuthContextValue = { user: { uid: "tester" } as User, profile: null, loading: false, signIn: async () => ({ uid: "tester" } as User), signOut: async () => undefined };
function mount(id: HomageId) {
  act(() => root.render(createElement(AuthContext.Provider, { value: auth }, createElement(ComponentPlayground, { id, ko: true }))));
}
function remount(id: HomageId) {
  act(() => root.unmount());
  root = createRoot(host);
  mount(id);
}

describe("homage components", () => {
  it.each(ids)("%s exports scoped HTML, React and a prompt", id => {
    const options = defaultOptions(id);
    const source = componentSources(id, options, true);
    expect(source.scope).toMatch(new RegExp("^coa-" + id + "-"));
    expect(source.html).toContain('class="' + source.scope + '"');
    expect(source.css).toContain("prefers-reduced-motion");
    expect(source.css).not.toMatch(/(^|\n)\.(btn|button|container|input|icon)\b/);
    const react = generateComponentCode(id, options, true);
    expect(react).toContain("export default function " + HOMAGE[id].component);
    expect(react).not.toMatch(/\sclass=|\sfor=|stroke-width=|\schecked[\s>]/);
    expect(generateHtmlCode(id, options, true)).toContain("<style>");
    const prompt = generatePrompt(id, options, true);
    expect(prompt).toContain("Add this UI element from the Color of Apple UI Kit");
    expect(prompt).toContain("Type: " + HOMAGE[id].kind);
    expect(prompt).toContain(source.html);
    expect(prompt).not.toMatch(/uiverse/i);
  });

  it("converts markup to JSX and escapes braces in text", () => {
    expect(htmlToJsx('<label class="a" for="b"><input type="checkbox" checked><span>{x}</span></label>'))
      .toBe('<label className="a" htmlFor="b"><input type="checkbox" defaultChecked /><span>{"{"}x{"}"}</span></label>');
  });

  it("copies the prompt from the Copy Prompt tab with current settings", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    mount("star-burst");
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".lk-code-tabs [role=tab]"));
    act(() => tabs.find(tab => tab.textContent === "Copy Prompt")!.click());
    expect(document.querySelector(".lk-copy-code")!.textContent).toContain("프롬프트 복사");
    const select = Array.from(document.querySelectorAll<HTMLLabelElement>(".lk-controls label")).find(label => label.querySelector("span")?.textContent === "shape")!.querySelector("select")!;
    act(() => { select.value = "circle"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => document.querySelector<HTMLButtonElement>(".lk-copy-code")!.click());
    const copied = String(writeText.mock.calls.at(-1)?.[0]);
    expect(copied).toContain("Element: Star Burst Button");
    expect(copied).toContain('- shape: "circle"');
    expect(copied).toContain("circle(50% at 50% 50%)");
  });

  it("offers the prompt for the older components too", () => {
    expect(generatePrompt("fold-button", defaultOptions("fold-button"), true)).toContain("JavaScript:");
    expect(generatePrompt("image-reveal", defaultOptions("image-reveal"), true)).toContain("Type: image card");
  });

  it("renders real form controls in the preview", () => {
    mount("vault-lock");
    const lock = document.querySelector<HTMLInputElement>(".lk-homage input[role=switch]")!;
    expect(lock.checked).toBe(false);
    act(() => lock.click());
    expect(lock.checked).toBe(true);
    remount("nebula-search");
    expect(document.querySelector<HTMLInputElement>(".lk-homage input[type=search]")!.placeholder).toBe("Search...");
    remount("blueprint-frame");
    expect(document.querySelector(".lk-homage [data-size]")!.textContent).toBe("0 × 0");
  });
});
