// Color of Apple UI Kit — homage components.
// Each entry keeps the feeling of a public reference but is redrawn from scratch:
// new shapes, motion paths, structure and palette hooks. See docs/ui-kit-provenance.md.
import type { LibraryItemId } from "./catalog";
import type { ComponentOptions, Setting } from "./settings";

export type HomageId = Exclude<LibraryItemId, "fold-button" | "slime-toggle" | "glass-drop" | "image-reveal">;
export type Colors = (variant: string) => { fill: string; ink: string };
export type HomageBuild = { css: string; html: string; js?: string };
export type HomageDef = {
  kind: string;
  component: string;
  settings: readonly Setting[];
  build: (settings: ComponentOptions, colors: Colors, scope: string, ko: boolean) => { css: string[]; html: string };
  mount?: (root: HTMLElement) => void | (() => void);
};

const VARIANT_VALUES = ["primary", "secondary", "accent", "neutral"].flatMap(family => [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(step => family + "-" + step));
const SIZES = ["small", "medium", "large"] as const;
const TONES = ["on-dark", "on-light"] as const;
const variant = (initial = "primary-500"): Setting => ({ key: "variant", kind: "select", values: VARIANT_VALUES, initial });
const size: Setting = { key: "size", kind: "select", values: SIZES, initial: "medium" };
const tone: Setting = { key: "tone", kind: "select", values: TONES, initial: "on-dark" };

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const px = (settings: ComponentOptions, base: number) => (settings.size === "small" ? base * 0.85 : settings.size === "large" ? base * 1.25 : base).toFixed(1).replace(/\.0$/, "") + "px";
const toneColor = (settings: ComponentOptions) => settings.tone === "on-light" ? "#1d1e22" : "#f4f3ef";
const text = (settings: ComponentOptions, key: string) => escapeHtml(String(settings[key] ?? ""));
const reduced = (s: string) => "@media (prefers-reduced-motion: reduce) { " + s + ", " + s + " *, " + s + " *::before, " + s + " *::after { animation: none !important; transition: none !important; } }";
const hidden = (s: string) => s + " input { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; opacity: 0; pointer-events: none; }";

const BURST_SHAPES: Record<string, string> = {
  star: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
  sparkle: "polygon(50% 0%, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0% 50%, 40% 40%)",
  diamond: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
  circle: "circle(50% at 50% 50%)",
};

const parseOptions = (value: unknown, fallback: string[]) => {
  const list = String(value ?? "").split(",").map(item => item.trim()).filter(Boolean).slice(0, 4);
  return list.length >= 2 ? list : fallback;
};
const FAMILIES = ["primary", "secondary", "accent", "neutral"] as const;
const variantParts = (value: unknown) => {
  const [family, step] = String(value ?? "primary-500").split("-");
  return { family, step: step ?? "500" };
};
const loaderLabel: Setting = { key: "label", kind: "text", initial: "Loading" };
const status = (scope: string, settings: ComponentOptions, inner: string) => '<div class="' + scope + '" role="status" aria-label="' + text(settings, "label") + '">' + inner + '</div>';
const isoCube = (x: number, y: number) => {
  const p = (points: number[][]) => points.map(([a, b]) => a.toFixed(2) + "," + b.toFixed(2)).join(" ");
  const w = 17.32;
  return '<g data-cube>'
    + '<polygon data-face="top" points="' + p([[x, y - 10], [x + w, y], [x, y + 10], [x - w, y]]) + '"></polygon>'
    + '<polygon data-face="left" points="' + p([[x - w, y], [x, y + 10], [x, y + 30], [x - w, y + 20]]) + '"></polygon>'
    + '<polygon data-face="right" points="' + p([[x, y + 10], [x + w, y], [x + w, y + 20], [x, y + 30]]) + '"></polygon>'
    + '</g>';
};
const RATING_SHAPES: Record<string, string> = {
  star: "M12 3.2l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.1l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z",
  heart: "M12 20.3s-7.6-4.6-7.6-10.2A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.6 2.5c0 5.6-7.6 10.2-7.6 10.2z",
  bolt: "M13.4 2.8 5.8 13.2h5.4l-1 8 7.9-10.6h-5.5z",
};
const TRACE_PATH = "M22 2H78A20 20 0 0 1 78 42H22A20 20 0 0 1 22 2Z";
const SPARK_PATH = "M10 2.5c.5 3.9 2.6 6 6.5 6.5-3.9.5-6 2.6-6.5 6.5-.5-3.9-2.6-6-6.5-6.5 3.9-.5 6-2.6 6.5-6.5zM18 13c.3 2 1.2 3 3.2 3.2-2 .3-3 1.2-3.2 3.2-.3-2-1.2-3-3.2-3.2 2-.2 3-1.2 3.2-3.2z";

export function mountBlueprint(root: HTMLElement) {
  const button = root.querySelector("button");
  const tag = root.querySelector("[data-size]");
  if (!button || !tag) return;
  const measure = () => { tag.textContent = Math.round(button.offsetWidth) + " × " + Math.round(button.offsetHeight); };
  measure();
  button.addEventListener("pointerenter", measure);
  button.addEventListener("focus", measure);
  return () => {
    button.removeEventListener("pointerenter", measure);
    button.removeEventListener("focus", measure);
  };
}

export const HOMAGE: Record<HomageId, HomageDef> = {
  "chime-bell": {
    kind: "icon button",
    component: "ChimeBellButton",
    settings: [
      { key: "label", kind: "text", initial: "Notifications" },
      variant(),
      size,
      { key: "badge", kind: "boolean", initial: true },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-chime-swing { 0% { transform: rotate(0); } 14% { transform: rotate(16deg); } 30% { transform: rotate(-13deg); } 46% { transform: rotate(9deg); } 62% { transform: rotate(-5deg); } 78% { transform: rotate(2deg); } 100% { transform: rotate(0); } }",
          "@keyframes coa-chime-clapper { 0% { transform: rotate(0); } 20% { transform: rotate(24deg); } 36% { transform: rotate(-19deg); } 52% { transform: rotate(12deg); } 68% { transform: rotate(-6deg); } 84% { transform: rotate(2deg); } 100% { transform: rotate(0); } }",
          "@keyframes coa-chime-wave-l { 0% { opacity: 0; transform: scale(0.7); } 30% { opacity: 0.85; } 100% { opacity: 0; transform: translateX(-0.25em) scale(1.35); } }",
          "@keyframes coa-chime-wave-r { 0% { opacity: 0; transform: scale(0.7); } 30% { opacity: 0.85; } 100% { opacity: 0; transform: translateX(0.25em) scale(1.35); } }",
          "@keyframes coa-chime-badge { 0% { transform: scale(1); } 40% { transform: scale(1.45); } 100% { transform: scale(1); } }",
          s + " {",
          "  position: relative; display: inline-grid; place-items: center; box-sizing: border-box;",
          "  width: 3.1em; height: 3.1em; padding: 0; border: 0; border-radius: 32%;",
          "  font-size: " + px(settings, 18) + "; background: " + fill + "; color: " + ink + "; cursor: pointer;",
          "  box-shadow: 0 0.35em 0.9em -0.3em color-mix(in srgb, " + fill + " 70%, transparent), inset 0 -0.12em 0 rgba(0, 0, 0, 0.14);",
          "  transition: transform 180ms ease, background-color 200ms ease; -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":hover { background: color-mix(in srgb, " + fill + " 86%, #ffffff); }",
          s + ":active { transform: scale(0.88); }",
          s + ":focus-visible { outline: 2px solid " + fill + "; outline-offset: 3px; }",
          s + " svg { width: 1.3em; height: 1.3em; overflow: visible; fill: currentColor; }",
          s + " [data-body], " + s + " [data-clapper] { transform-box: view-box; transform-origin: 12px 3px; }",
          s + ":is(:hover, :focus-visible) [data-body] { animation: coa-chime-swing 950ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both; }",
          s + ":is(:hover, :focus-visible) [data-clapper] { animation: coa-chime-clapper 950ms cubic-bezier(0.36, 0.07, 0.19, 0.97) 60ms both; }",
          s + " [data-wave] { position: absolute; top: 50%; left: 50%; width: 1.7em; height: 1.7em; margin: -0.85em; box-sizing: border-box; border: 0.11em solid transparent; border-radius: 50%; opacity: 0; pointer-events: none; }",
          s + " [data-wave='l'] { border-left-color: currentColor; }",
          s + " [data-wave='r'] { border-right-color: currentColor; }",
          s + ":is(:hover, :focus-visible) [data-wave='l'] { animation: coa-chime-wave-l 900ms ease-out 100ms 2; }",
          s + ":is(:hover, :focus-visible) [data-wave='r'] { animation: coa-chime-wave-r 900ms ease-out 100ms 2; }",
          s + " [data-badge] { position: absolute; top: 0.6em; right: 0.6em; width: 0.5em; height: 0.5em; border-radius: 50%; background: #ff4d5e; box-shadow: 0 0 0 0.14em " + fill + "; }",
          s + ":is(:hover, :focus-visible) [data-badge] { animation: coa-chime-badge 500ms cubic-bezier(0.34, 1.56, 0.64, 1) 120ms; }",
        ],
        html: '<button type="button" class="' + scope + '" aria-label="' + text(settings, "label") + '">'
          + '<svg viewBox="0 0 24 24" aria-hidden="true">'
          + '<path data-body d="M12 2.6c.6 0 1.05.45 1.05 1.05v.55a6.1 6.1 0 0 1 5 6v3.3c0 .5.16 1 .46 1.4l1.12 1.5c.5.66.03 1.6-.8 1.6H5.17c-.83 0-1.3-.94-.8-1.6l1.12-1.5c.3-.4.46-.9.46-1.4V10.2a6.1 6.1 0 0 1 5-6v-.55c0-.6.45-1.05 1.05-1.05z"></path>'
          + '<circle data-clapper cx="12" cy="19.9" r="1.8"></circle></svg>'
          + '<i data-wave="l"></i><i data-wave="r"></i>'
          + (settings.badge ? '<b data-badge></b>' : '')
          + '</button>',
      };
    },
  },
  "fader-mixer": {
    kind: "icon button",
    component: "FaderMixerButton",
    settings: [
      { key: "label", kind: "text", initial: "Adjust" },
      variant("secondary-500"),
      size,
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          s + " {",
          "  position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 0.5em; box-sizing: border-box;",
          "  width: 3em; height: 3em; padding: 0; border: 0; border-radius: 0.8em;",
          "  font-size: " + px(settings, 18) + "; background: " + fill + "; color: " + ink + "; cursor: pointer;",
          "  box-shadow: 0 0 0 0.14em color-mix(in srgb, " + fill + " 32%, transparent), 0 0.4em 1em -0.4em color-mix(in srgb, " + fill + " 80%, transparent);",
          "  transition: box-shadow 250ms ease, transform 150ms ease; -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":hover { box-shadow: 0 0 0 0.24em color-mix(in srgb, " + fill + " 40%, transparent), 0 0.4em 1em -0.4em color-mix(in srgb, " + fill + " 80%, transparent); }",
          s + ":active { transform: scale(0.92); }",
          s + ":focus-visible { outline: 2px solid " + fill + "; outline-offset: 4px; }",
          s + " [data-track] { position: relative; width: 0.12em; height: 1.45em; border-radius: 1em; background: color-mix(in srgb, currentColor 45%, transparent); }",
          s + " [data-track]::after {",
          "  content: ''; position: absolute; left: 50%; top: var(--from); width: 0.5em; height: 0.32em; margin: -0.16em 0 0 -0.25em;",
          "  border-radius: 0.2em; background: currentColor;",
          "  box-shadow: 0 0 0 0.1em " + fill + ", 0 0 0.4em color-mix(in srgb, currentColor 60%, transparent);",
          "  transition: top 450ms cubic-bezier(0.34, 1.56, 0.64, 1);",
          "}",
          s + ":is(:hover, :focus-visible) [data-track]::after { top: var(--to); }",
          s + " [data-track]:nth-child(1) { --from: 28%; --to: 72%; }",
          s + " [data-track]:nth-child(2) { --from: 70%; --to: 22%; }",
          s + " [data-track]:nth-child(3) { --from: 46%; --to: 64%; }",
          s + " [data-track]:nth-child(2)::after { transition-delay: 60ms; }",
          s + " [data-track]:nth-child(3)::after { transition-delay: 120ms; }",
        ],
        html: '<button type="button" class="' + scope + '" aria-label="' + text(settings, "label") + '"><span data-track></span><span data-track></span><span data-track></span></button>',
      };
    },
  },
  "star-burst": {
    kind: "button",
    component: "StarBurstButton",
    settings: [
      { key: "label", kind: "text", initial: "Shine" },
      variant("accent-500"),
      { key: "shape", kind: "select", values: ["star", "sparkle", "diamond", "circle"], initial: "star" },
      size,
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const shape = BURST_SHAPES[String(settings.shape)] ?? BURST_SHAPES.star;
      const s = "." + scope;
      const emitter = '<span data-emit aria-hidden="true"><i></i><i></i><i></i></span>';
      return {
        css: [
          "@keyframes coa-burst-out { 0% { transform: scale(0.5) rotate(0deg); opacity: 0.8; } 100% { transform: scale(7) rotate(72deg); opacity: 0; } }",
          s + " {",
          "  position: relative; isolation: isolate; display: inline-flex; align-items: center; justify-content: space-between; gap: 1.1em;",
          "  box-sizing: border-box; min-width: 12.5em; max-width: 100%; padding: 1.05em 1.35em; border: 0; border-radius: 0.9em;",
          "  font-family: inherit; font-size: " + px(settings, 13) + "; font-weight: 700; line-height: 1.1; letter-spacing: 0.08em; text-transform: uppercase;",
          "  background: " + fill + "; color: " + ink + "; overflow: hidden; cursor: pointer;",
          "  box-shadow: 0 0.5em 1.2em -0.5em color-mix(in srgb, " + fill + " 75%, #000000);",
          "  transition: transform 200ms ease, filter 200ms ease; -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":hover { filter: brightness(1.06); }",
          s + ":active { transform: scale(0.97); }",
          s + ":focus-visible { outline: 2px solid " + fill + "; outline-offset: 3px; }",
          s + " [data-label] { position: relative; z-index: 1; flex: 1; text-align: center; }",
          s + " [data-emit] { position: relative; flex: none; width: 1.1em; height: 1.1em; }",
          s + " [data-emit] i { position: absolute; inset: 0; clip-path: " + shape + "; background: color-mix(in srgb, currentColor 42%, transparent); opacity: 0; animation: coa-burst-out 2200ms cubic-bezier(0.2, 0.6, 0.3, 1) infinite; }",
          s + " [data-emit] i:first-child { background: currentColor; opacity: 0.95; transform: scale(0.6); animation: none; transition: transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1); }",
          s + " [data-emit] i:nth-child(3) { animation-delay: 1100ms; }",
          s + ":is(:hover, :focus-visible) [data-emit] i:first-child { transform: scale(0.75) rotate(36deg); }",
          s + ":is(:hover, :focus-visible) [data-emit] i:not(:first-child) { animation-duration: 1100ms; }",
          s + ":is(:hover, :focus-visible) [data-emit] i:nth-child(3) { animation-delay: 550ms; }",
        ],
        html: '<button type="button" class="' + scope + '">' + emitter + '<span data-label>' + text(settings, "label") + '</span>' + emitter + '</button>',
      };
    },
  },
  "blueprint-frame": {
    kind: "button",
    component: "BlueprintFrameButton",
    settings: [
      { key: "label", kind: "text", initial: "Start designing" },
      variant("primary-400"),
      size,
      { key: "dimensions", kind: "boolean", initial: true },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          s + " {",
          "  --line: color-mix(in srgb, " + fill + " 72%, #ffffff);",
          "  position: relative; isolation: isolate; display: inline-flex; box-sizing: border-box; padding: 0.85em 1.05em;",
          "  font-size: " + px(settings, 16) + ";",
          "}",
          s + " > button {",
          "  position: relative; display: inline-flex; align-items: center; gap: 0.5em; padding: 0.8em 1.3em; border: 0; border-radius: 0.65em;",
          "  font-family: inherit; font-size: 1em; font-weight: 650; line-height: 1.2; background: " + fill + "; color: " + ink + "; cursor: pointer;",
          "  box-shadow: 0 0.1em 0.15em rgba(0, 0, 0, 0.12), 0 0.9em 1.4em -0.6em rgba(0, 0, 0, 0.45);",
          "  transition: transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 250ms ease;",
          "}",
          s + " > button svg { width: 1.15em; height: 1.15em; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; transition: transform 350ms ease; }",
          s + ":is(:hover, :focus-within) > button { transform: translateY(-0.12em); }",
          s + " > button:hover svg { transform: rotate(-12deg) translateY(-0.06em); }",
          s + " > button:active { transform: scale(0.97); }",
          s + " > button:focus-visible { outline: 2px solid var(--line); outline-offset: 3px; }",
          s + " [data-line] { position: absolute; background: var(--line); pointer-events: none; transition: transform 220ms ease-in-out; }",
          s + " [data-line='t'] { top: 0; left: 0; right: 0; height: 1px; transform: scaleX(0); transform-origin: left; }",
          s + " [data-line='r'] { top: 0; right: 0; bottom: 0; width: 1px; transform: scaleY(0); transform-origin: top; }",
          s + " [data-line='b'] { bottom: 0; left: 0; right: 0; height: 1px; transform: scaleX(0); transform-origin: right; }",
          s + " [data-line='l'] { top: 0; left: 0; bottom: 0; width: 1px; transform: scaleY(0); transform-origin: bottom; }",
          s + ":is(:hover, :focus-within) [data-line] { transform: none; }",
          s + ":is(:hover, :focus-within) [data-line='t'] { transition-delay: 120ms; }",
          s + ":is(:hover, :focus-within) [data-line='r'] { transition-delay: 240ms; }",
          s + ":is(:hover, :focus-within) [data-line='b'] { transition-delay: 360ms; }",
          s + ":is(:hover, :focus-within) [data-line='l'] { transition-delay: 480ms; }",
          s + " [data-handle] {",
          "  position: absolute; z-index: 1; top: 50%; left: 50%; width: 0.5em; height: 0.5em; margin: -0.25em; box-sizing: border-box;",
          "  border: 1.5px solid var(--line); background: #ffffff; opacity: 0; transform: scale(0.4); pointer-events: none;",
          "  transition: top 320ms cubic-bezier(0.6, 0, 0.3, 1), left 320ms cubic-bezier(0.6, 0, 0.3, 1), opacity 200ms ease, transform 320ms ease;",
          "}",
          s + ":is(:hover, :focus-within) [data-handle] { opacity: 1; transform: none; }",
          s + ":is(:hover, :focus-within) [data-handle='tl'] { top: 0; left: 0; }",
          s + ":is(:hover, :focus-within) [data-handle='tr'] { top: 0; left: 100%; transition-delay: 100ms; }",
          s + ":is(:hover, :focus-within) [data-handle='br'] { top: 100%; left: 100%; transition-delay: 200ms; }",
          s + ":is(:hover, :focus-within) [data-handle='bl'] { top: 100%; left: 0; transition-delay: 300ms; }",
          s + " [data-size] {",
          "  position: absolute; top: 100%; left: 50%; margin-top: 0.7em; padding: 0.2em 0.5em; border-radius: 0.3em;",
          "  background: var(--line); color: #10131a; font: 600 0.62em/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap;",
          "  opacity: 0; transform: translate(-50%, 0.3em); pointer-events: none; transition: opacity 200ms ease, transform 300ms ease;",
          "}",
          s + ":is(:hover, :focus-within) [data-size] { opacity: 1; transform: translate(-50%, 0); transition-delay: 560ms; }",
        ],
        html: '<div class="' + scope + '">'
          + '<i data-line="t"></i><i data-line="r"></i><i data-line="b"></i><i data-line="l"></i>'
          + '<i data-handle="tl"></i><i data-handle="tr"></i><i data-handle="br"></i><i data-handle="bl"></i>'
          + '<button type="button">' + text(settings, "label")
          + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L15.6 5a2.1 2.1 0 0 1 3 0l.4.4a2.1 2.1 0 0 1 0 3L8.6 18.8z"></path><path d="M13.6 7l3.4 3.4"></path><path d="M4 20h7"></path></svg>'
          + '</button>'
          + (settings.dimensions ? '<span data-size aria-hidden="true">Hug</span>' : '')
          + '</div>',
      };
    },
    mount: mountBlueprint,
  },
  "aurora-ring": {
    kind: "button",
    component: "AuroraRingButton",
    settings: [
      { key: "label", kind: "text", initial: "Launch" },
      variant("primary-500"),
      { key: "glow", kind: "select", values: VARIANT_VALUES, initial: "accent-400" },
      size,
    ],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const { fill: glow } = colors(String(settings.glow));
      const s = "." + scope;
      return {
        css: [
          "@property --coa-aurora-turn { syntax: '<angle>'; inherits: true; initial-value: 0deg; }",
          "@keyframes coa-aurora-spin { to { --coa-aurora-turn: 360deg; } }",
          s + " {",
          "  position: relative; isolation: isolate; display: inline-grid; place-items: center; box-sizing: border-box; padding: 2px; border: 0; border-radius: 1.05em;",
          "  background: conic-gradient(from var(--coa-aurora-turn), " + fill + ", transparent 22% 30%, " + glow + " 50%, transparent 72% 80%, " + fill + ");",
          "  font-family: inherit; font-size: " + px(settings, 16) + "; font-weight: 650; line-height: 1.1; color: #f5f6fa; cursor: pointer;",
          "  animation: coa-aurora-spin 5s linear infinite paused; transition: transform 200ms ease; -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":is(:hover, :focus-visible) { animation-play-state: running; }",
          s + ":active { transform: scale(0.97); }",
          s + ":focus-visible { outline: 2px solid " + glow + "; outline-offset: 4px; }",
          s + " [data-face] { position: relative; z-index: 1; display: block; padding: 1.05em 2.1em; border-radius: calc(1.05em - 2px); background: #121317; letter-spacing: 0.01em; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07); }",
          s + " [data-halo] { position: absolute; z-index: -1; inset: -0.25em; border-radius: inherit; background: inherit; filter: blur(1.1em); opacity: 0.45; pointer-events: none; transition: opacity 300ms ease, inset 300ms ease; }",
          s + ":hover [data-halo] { opacity: 0.75; }",
          s + ":active [data-halo] { opacity: 1; inset: -0.45em; }",
        ],
        html: '<button type="button" class="' + scope + '"><span data-halo aria-hidden="true"></span><span data-face>' + text(settings, "label") + '</span></button>',
      };
    },
  },
  "jelly-check": {
    kind: "checkbox",
    component: "JellyCheckbox",
    settings: [
      { key: "label", kind: "text", initial: "Remember me" },
      variant(),
      size,
      tone,
      { key: "checked", kind: "boolean", initial: true },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const t = toneColor(settings);
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-jelly-squish { 0% { transform: scale(1, 1); } 25% { transform: scale(1.32, 0.72); } 42% { transform: scale(0.78, 1.22); } 58% { transform: scale(1.12, 0.9); } 74% { transform: scale(0.96, 1.04); } 100% { transform: scale(1, 1); } }",
          s + " { position: relative; display: inline-flex; align-items: center; gap: 0.7em; font-family: inherit; font-size: " + px(settings, 16) + "; font-weight: 550; color: " + t + "; cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }",
          hidden(s),
          s + " [data-box] { position: relative; display: grid; place-items: center; flex: none; width: 1.6em; height: 1.6em; border-radius: 0.5em; box-shadow: inset 0 0 0 0.12em color-mix(in srgb, " + t + " 38%, transparent); transition: box-shadow 200ms ease; }",
          s + " [data-box]::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: " + fill + "; transform: scale(0); transition: transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1), border-radius 320ms ease; }",
          s + " svg { position: relative; width: 1.1em; height: 1.1em; fill: none; stroke: " + ink + "; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }",
          s + " path { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 250ms ease; }",
          s + ":hover [data-box] { box-shadow: inset 0 0 0 0.12em color-mix(in srgb, " + fill + " 75%, " + t + "); }",
          s + " input:checked + [data-box] { box-shadow: inset 0 0 0 0.12em " + fill + "; animation: coa-jelly-squish 600ms ease; }",
          s + " input:checked + [data-box]::before { transform: scale(1); border-radius: inherit; }",
          s + " input:checked + [data-box] path { stroke-dashoffset: 0; transition-delay: 160ms; }",
          s + " input:focus-visible + [data-box] { outline: 2px solid " + fill + "; outline-offset: 3px; }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox"' + (settings.checked ? " checked" : "") + '><span data-box aria-hidden="true"><svg viewBox="0 0 24 24"><path pathLength="1" d="M6 12.5l4 4 8-9"></path></svg></span><span data-text>' + text(settings, "label") + '</span></label>',
      };
    },
  },
  "ripple-check": {
    kind: "checkbox",
    component: "RippleCheckbox",
    settings: [
      { key: "label", kind: "text", initial: "Notify me" },
      variant("secondary-500"),
      { key: "shape", kind: "select", values: ["circle", "rounded"], initial: "circle" },
      size,
      tone,
      { key: "checked", kind: "boolean", initial: false },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const t = toneColor(settings);
      const radius = settings.shape === "rounded" ? "0.45em" : "50%";
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-ripple-ring { 0% { opacity: 0.9; transform: scale(1); } 100% { opacity: 0; transform: scale(1.9); } }",
          s + " { position: relative; display: inline-flex; align-items: center; gap: 0.7em; font-family: inherit; font-size: " + px(settings, 16) + "; font-weight: 550; color: " + t + "; cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }",
          hidden(s),
          s + " [data-dot] { position: relative; display: grid; place-items: center; flex: none; width: 1.7em; height: 1.7em; border-radius: " + radius + "; box-shadow: inset 0 0 0 0.13em color-mix(in srgb, " + t + " 40%, transparent); transition: background-color 250ms ease, box-shadow 250ms ease, transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1); }",
          s + " [data-dot]::before, " + s + " [data-dot]::after { content: ''; position: absolute; inset: 0; border-radius: inherit; opacity: 0; pointer-events: none; }",
          s + " [data-dot]::before { box-shadow: 0 0 0 0.14em " + fill + "; }",
          s + " [data-dot]::after { box-shadow: 0 0 0 0.07em " + fill + "; }",
          s + " svg { width: 1.05em; height: 1.05em; fill: none; stroke: " + ink + "; stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round; opacity: 0; transform: scale(0.2) rotate(-50deg); transition: transform 350ms cubic-bezier(0.34, 1.7, 0.5, 1), opacity 200ms ease; }",
          s + ":hover [data-dot] { transform: scale(1.07); box-shadow: inset 0 0 0 0.18em color-mix(in srgb, " + fill + " 70%, " + t + "); }",
          s + ":active [data-dot] { transform: scale(0.9); }",
          s + " input:checked + [data-dot] { background: " + fill + "; box-shadow: inset 0 0 0 0.13em " + fill + "; }",
          s + " input:checked + [data-dot]::before { animation: coa-ripple-ring 600ms ease-out; }",
          s + " input:checked + [data-dot]::after { animation: coa-ripple-ring 700ms ease-out 120ms; }",
          s + " input:checked + [data-dot] svg { opacity: 1; transform: none; transition-delay: 60ms; }",
          s + " input:focus-visible + [data-dot] { outline: 2px solid " + fill + "; outline-offset: 3px; }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox"' + (settings.checked ? " checked" : "") + '><span data-dot aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2 8.8-8.9"></path></svg></span><span data-text>' + text(settings, "label") + '</span></label>',
      };
    },
  },
  "marker-todo": {
    kind: "checkbox",
    component: "MarkerTodo",
    settings: [
      { key: "label", kind: "text", initial: "Water the plants" },
      variant("accent-300"),
      { key: "mark", kind: "select", values: ["highlight", "strike"], initial: "highlight" },
      size,
      tone,
      { key: "checked", kind: "boolean", initial: false },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const t = toneColor(settings);
      const strike = settings.mark === "strike";
      const s = "." + scope;
      const markCss = strike ? [
        s + " [data-strike] { position: absolute; left: -0.1em; top: 50%; width: calc(100% + 0.2em); height: 0.5em; margin-top: -0.22em; overflow: visible; fill: none; stroke: " + fill + "; stroke-width: 1.8; stroke-linecap: round; pointer-events: none; }",
        s + " [data-strike] path { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 400ms cubic-bezier(0.65, 0, 0.35, 1) 120ms; }",
        s + " input:checked ~ [data-text] { color: color-mix(in srgb, " + t + " 60%, transparent); }",
        s + " input:checked ~ [data-text] [data-strike] path { stroke-dashoffset: 0; }",
      ] : [
        s + " [data-text] {",
        "  border-radius: 0.25em 0.5em 0.3em 0.55em;",
        "  background: linear-gradient(100deg, transparent 0.15em, color-mix(in srgb, " + fill + " 92%, transparent) 0.3em, color-mix(in srgb, " + fill + " 80%, transparent) calc(100% - 0.35em), transparent calc(100% - 0.15em)) no-repeat 0 62% / 0% 74%;",
        "  transition: background-size 450ms cubic-bezier(0.65, 0, 0.35, 1) 120ms;",
        "}",
        s + " input:checked ~ [data-text] { background-size: 100% 74%; color: " + ink + "; transition: background-size 450ms cubic-bezier(0.65, 0, 0.35, 1) 120ms, color 200ms ease 300ms; }",
      ];
      return {
        css: [
          s + " { position: relative; display: inline-flex; align-items: center; gap: 0.65em; font-family: inherit; font-size: " + px(settings, 17) + "; font-weight: 600; color: " + t + "; cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }",
          hidden(s),
          s + " [data-box] { flex: none; width: 1.75em; height: 1.75em; overflow: visible; fill: none; stroke-linecap: round; stroke-linejoin: round; }",
          s + " [data-frame] { stroke: color-mix(in srgb, " + t + " 75%, transparent); stroke-width: 2; transform-box: fill-box; transform-origin: center; transition: transform 200ms ease; }",
          s + " [data-tick] { stroke: " + fill + "; stroke-width: 3.2; stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 380ms cubic-bezier(0.65, 0, 0.35, 1); }",
          s + ":hover [data-frame] { transform: rotate(-4deg) scale(1.04); }",
          s + " input:checked + [data-box] [data-tick] { stroke-dashoffset: 0; }",
          s + " input:focus-visible + [data-box] { outline: 2px solid " + fill + "; outline-offset: 3px; border-radius: 0.3em; }",
          s + " [data-text] { position: relative; padding: 0.05em 0.2em; transition: color 300ms ease; }",
          ...markCss,
        ],
        html: '<label class="' + scope + '"><input type="checkbox"' + (settings.checked ? " checked" : "") + '>'
          + '<svg data-box viewBox="0 0 28 28" aria-hidden="true">'
          + '<path data-frame d="M4.5 5.2c5.6-.9 12.4-1.1 18.6-.3.6 5.9.5 12.2-.2 18.3-6.1.7-12.4.6-18.2-.1-.8-5.9-.9-12 .1-17.9z"></path>'
          + '<path data-tick pathLength="1" d="M7.5 14.6c1.6 1.2 3 2.7 4.3 4.6 2.6-5.1 5.9-9.4 10.4-13.4"></path></svg>'
          + '<span data-text>' + text(settings, "label")
          + (strike ? '<svg data-strike viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M1 6.2C18 3.8 33 7.4 50 5.1S83 3.9 99 5.6"></path></svg>' : '')
          + '</span></label>',
      };
    },
  },
  "morph-play": {
    kind: "icon toggle",
    component: "MorphPlayButton",
    settings: [
      { key: "label", kind: "text", initial: "Play" },
      variant("primary-600"),
      size,
      { key: "ring", kind: "boolean", initial: true },
      { key: "playing", kind: "boolean", initial: false },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-play-ring { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }",
          s + " {",
          "  position: relative; display: inline-grid; place-items: center; box-sizing: border-box; width: 3.4em; height: 3.4em; border-radius: 50%;",
          "  font-size: " + px(settings, 16) + "; background: " + fill + "; color: " + ink + "; cursor: pointer;",
          "  box-shadow: 0 0.5em 1.1em -0.45em color-mix(in srgb, " + fill + " 80%, #000000);",
          "  transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1); -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":hover { transform: scale(1.06); }",
          s + ":active { transform: scale(0.92); }",
          s + ":has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: 0.5em; }",
          s + " input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: 50%; opacity: 0; cursor: pointer; }",
          s + " [data-glyph] { position: relative; width: 1.3em; height: 1.3em; transition: transform 400ms cubic-bezier(0.65, 0, 0.35, 1); }",
          s + " [data-glyph] i { position: absolute; inset: 0; background: currentColor; transition: clip-path 400ms cubic-bezier(0.65, 0, 0.35, 1); }",
          s + " [data-glyph] i:first-child { clip-path: polygon(25% 16.7%, 54.2% 33.3%, 54.2% 66.7%, 25% 83.3%); }",
          s + " [data-glyph] i:last-child { clip-path: polygon(54.2% 33.3%, 83.3% 50%, 83.3% 50%, 54.2% 66.7%); }",
          s + " input:checked ~ [data-glyph] { transform: rotate(180deg); }",
          s + " input:checked ~ [data-glyph] i:first-child { clip-path: polygon(22.9% 18.75%, 41.7% 18.75%, 41.7% 81.25%, 22.9% 81.25%); }",
          s + " input:checked ~ [data-glyph] i:last-child { clip-path: polygon(58.3% 18.75%, 77.1% 18.75%, 77.1% 81.25%, 58.3% 81.25%); }",
          s + " [data-ring] { position: absolute; inset: -0.32em; width: calc(100% + 0.64em); height: calc(100% + 0.64em); overflow: visible; transform: rotate(-90deg); fill: none; stroke-width: 2; stroke-linecap: round; pointer-events: none; }",
          s + " [data-ring] circle:first-child { stroke: color-mix(in srgb, " + fill + " 22%, transparent); opacity: 0; transition: opacity 300ms ease; }",
          s + " [data-ring] circle:last-child { stroke: " + fill + "; stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0; transition: opacity 300ms ease; }",
          s + " input:checked ~ [data-ring] circle { opacity: 1; }",
          s + " input:checked ~ [data-ring] circle:last-child { animation: coa-play-ring 3.2s linear infinite; }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox" aria-label="' + text(settings, "label") + '"' + (settings.playing ? " checked" : "") + '>'
          + (settings.ring ? '<svg data-ring viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5"></circle><circle cx="24" cy="24" r="22.5" pathLength="1"></circle></svg>' : '')
          + '<span data-glyph aria-hidden="true"><i></i><i></i></span></label>',
      };
    },
  },
  "vault-lock": {
    kind: "switch",
    component: "VaultLockSwitch",
    settings: [
      { key: "label", kind: "text", initial: "Lock" },
      variant("secondary-500"),
      size,
      { key: "locked", kind: "boolean", initial: false },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      const off = "#474b56";
      return {
        css: [
          "@keyframes coa-vault-spark { 0% { opacity: 0; transform: translate(0, 0) scale(0.4); } 30% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1); } }",
          s + " {",
          "  --hole: " + off + ";",
          "  position: relative; display: inline-grid; place-items: center; box-sizing: border-box; width: 4em; height: 4em; border-radius: 1.3em;",
          "  font-size: " + px(settings, 16) + "; background: " + off + "; color: #ffffff; cursor: pointer;",
          "  box-shadow: inset 0 -0.18em 0 rgba(0, 0, 0, 0.18);",
          "  transition: background-color 350ms ease, color 350ms ease, transform 200ms ease; -webkit-tap-highlight-color: transparent;",
          "}",
          s + ":has(input:checked) { --hole: " + fill + "; background: " + fill + "; color: " + ink + "; }",
          s + ":active { transform: scale(0.94); }",
          s + ":has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: 4px; }",
          s + " input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: inherit; opacity: 0; cursor: pointer; }",
          s + " svg { width: 2.1em; height: 2.1em; overflow: visible; }",
          s + " [data-shackle] { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; transform-box: view-box; transform-origin: 21.5px 15px; transform: translateY(-2.6px) rotate(22deg); transition: transform 450ms cubic-bezier(0.34, 1.56, 0.64, 1); }",
          s + " [data-body] { fill: currentColor; transition: fill 350ms ease; }",
          s + " [data-key] { fill: var(--hole); stroke: var(--hole); stroke-width: 2; stroke-linecap: round; transform-box: view-box; transform-origin: 16px 21px; transition: transform 450ms cubic-bezier(0.65, 0, 0.35, 1) 100ms, fill 350ms ease, stroke 350ms ease; }",
          s + " input:checked ~ svg [data-shackle] { transform: none; }",
          s + " input:checked ~ svg [data-key] { transform: rotate(90deg); }",
          s + " [data-spark] { position: absolute; top: 22%; right: 20%; width: 0.28em; height: 0.28em; border-radius: 50%; background: currentColor; opacity: 0; pointer-events: none; }",
          s + " [data-spark]:nth-of-type(1) { --dx: 0.9em; --dy: -0.15em; }",
          s + " [data-spark]:nth-of-type(2) { --dx: 0.65em; --dy: -0.75em; }",
          s + " [data-spark]:nth-of-type(3) { --dx: 0.05em; --dy: -1em; }",
          s + " input:checked ~ [data-spark] { animation: coa-vault-spark 550ms ease-out 200ms; }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox" role="switch" aria-label="' + text(settings, "label") + '"' + (settings.locked ? " checked" : "") + '>'
          + '<svg viewBox="0 0 32 32" aria-hidden="true">'
          + '<path data-shackle d="M10.5 15v-4.5a5.5 5.5 0 0 1 11 0V15"></path>'
          + '<rect data-body x="6.5" y="14" width="19" height="14" rx="4"></rect>'
          + '<g data-key><circle cx="16" cy="20" r="2.1"></circle><path d="M16 21.2v3.1"></path></g></svg>'
          + '<i data-spark></i><i data-spark></i><i data-spark></i></label>',
      };
    },
  },
  "nebula-search": {
    kind: "input",
    component: "NebulaSearch",
    settings: [
      { key: "placeholder", kind: "text", initial: "Search..." },
      variant("primary-500"),
      { key: "glow", kind: "select", values: VARIANT_VALUES, initial: "accent-500" },
      size,
      { key: "shortcut", kind: "text", initial: "⌘K" },
    ],
    build(settings, colors, scope) {
      const { fill: a } = colors(String(settings.variant));
      const { fill: b } = colors(String(settings.glow));
      const s = "." + scope;
      const shortcut = String(settings.shortcut ?? "").trim();
      return {
        css: [
          "@property --coa-nebula-turn { syntax: '<angle>'; inherits: true; initial-value: 20deg; }",
          "@keyframes coa-nebula-sheen { 0%, 55% { left: -60%; } 100% { left: 140%; } }",
          s + " {",
          "  --coa-nebula-turn: 20deg;",
          "  position: relative; isolation: isolate; display: block; box-sizing: border-box; width: 19em; max-width: 100%;",
          "  font-family: inherit; font-size: " + px(settings, 16) + "; transition: --coa-nebula-turn 1.6s cubic-bezier(0.45, 0, 0.2, 1);",
          "}",
          s + ":hover { --coa-nebula-turn: 160deg; }",
          s + ":focus-within { --coa-nebula-turn: 380deg; transition-duration: 3.2s; }",
          s + " [data-rim], " + s + " [data-glow] { position: absolute; inset: 0; border-radius: 1em; pointer-events: none; background: conic-gradient(from var(--coa-nebula-turn), transparent 0% 8%, " + a + " 16%, transparent 30% 52%, " + b + " 64%, transparent 78% 100%); }",
          s + " [data-glow] { z-index: -1; inset: -0.3em; filter: blur(1.2em); opacity: 0.55; transition: opacity 400ms ease; }",
          s + ":focus-within [data-glow] { opacity: 0.85; }",
          s + " [data-field] { position: relative; z-index: 1; display: flex; align-items: center; gap: 0.7em; box-sizing: border-box; height: 3.3em; margin: 2px; padding: 0 0.55em 0 1em; border-radius: calc(1em - 2px); background: #09090d; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05); }",
          s + " [data-icon] { flex: none; width: 1.25em; height: 1.25em; fill: none; stroke: color-mix(in srgb, " + a + " 45%, #d9d9e3); stroke-width: 2; stroke-linecap: round; transition: transform 300ms ease; }",
          s + ":focus-within [data-icon] { transform: scale(1.08) rotate(-8deg); }",
          s + " input { flex: 1; min-width: 0; height: 100%; margin: 0; padding: 0; border: 0; outline: none; background: transparent; color: #f2f2f7; font: inherit; font-size: 1.05em; -webkit-appearance: none; appearance: none; }",
          s + " [data-field] input:is(:focus, :focus-visible) { outline: none; box-shadow: none; }",
          s + " input::placeholder { color: #8f8a9c; }",
          s + " input::-webkit-search-cancel-button { -webkit-appearance: none; }",
          s + " kbd { position: relative; flex: none; overflow: hidden; padding: 0.4em 0.6em; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 0.55em; background: linear-gradient(180deg, #17151f, #0d0c12); color: #b9b4c8; font: 600 0.78em/1 ui-monospace, SFMono-Regular, Menlo, monospace; transition: opacity 300ms ease; }",
          s + " kbd::after { content: ''; position: absolute; top: -50%; bottom: -50%; left: -60%; width: 40%; background: linear-gradient(90deg, transparent, color-mix(in srgb, " + b + " 50%, transparent), transparent); transform: skewX(-20deg); animation: coa-nebula-sheen 3.6s ease-in-out infinite; }",
          s + ":focus-within kbd { opacity: 0.4; }",
        ],
        html: '<label class="' + scope + '"><span data-glow aria-hidden="true"></span><span data-rim aria-hidden="true"></span><span data-field>'
          + '<svg data-icon viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4.2 4.2"></path></svg>'
          + '<input type="search" spellcheck="false" autocomplete="off" placeholder="' + text(settings, "placeholder") + '" aria-label="' + text(settings, "placeholder") + '">'
          + (shortcut ? '<kbd>' + escapeHtml(shortcut) + '</kbd>' : '')
          + '</span></label>',
      };
    },
  },
  "folder-card": {
    kind: "card",
    component: "FolderFanCard",
    settings: [
      { key: "label", kind: "text", initial: "Projects" },
      { key: "caption", kind: "text", initial: "12 files" },
      variant("primary-500"),
      size,
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      const light = "color-mix(in srgb, " + fill + ", #ffffff 20%)";
      return {
        css: [
          s + " { display: inline-grid; place-items: center; box-sizing: border-box; padding: 3.4em 1.2em 0.6em; font-family: inherit; font-size: " + px(settings, 15) + "; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; }",
          s + " [data-folder] { position: relative; width: 14em; height: 9.5em; perspective: 60em; }",
          s + ":focus-visible [data-folder] { outline: 2px solid " + fill + "; outline-offset: 0.5em; border-radius: 1em; }",
          s + " [data-back] { position: absolute; inset: 0; border-radius: 0.2em 1em 1em 1em; background: color-mix(in srgb, " + fill + ", #000000 30%); }",
          s + " [data-back]::before { content: ''; position: absolute; left: 0; bottom: calc(100% - 1px); width: 5.6em; height: 1.1em; border-radius: 0.8em 0 0 0; background: inherit; clip-path: polygon(0 0, 74% 0, 100% 100%, 0 100%); }",
          s + " [data-sheet] { position: absolute; left: 1em; right: 1em; top: 0.7em; bottom: 0.8em; border-radius: 0.6em; background: repeating-linear-gradient(180deg, transparent 0 1.1em, rgba(20, 22, 30, 0.09) 1.1em calc(1.1em + 1px)) 0 1.4em / 100% calc(100% - 2.2em) no-repeat, #f6f4ef; box-shadow: 0 0.25em 0.6em rgba(0, 0, 0, 0.22); transform-origin: 50% 100%; transition: transform 480ms cubic-bezier(0.34, 1.45, 0.64, 1); }",
          s + " [data-sheet]:nth-of-type(2) { background-color: color-mix(in srgb, " + fill + " 16%, #ffffff); }",
          s + " [data-sheet]:nth-of-type(3) { background-color: color-mix(in srgb, " + fill + " 8%, #ffffff); transition-delay: 40ms; }",
          s + " [data-sheet]:nth-of-type(4) { transition-delay: 80ms; }",
          s + ":is(:hover, :focus-visible) [data-sheet]:nth-of-type(2) { transform: translate(-1.7em, -2.6em) rotate(-13deg); }",
          s + ":is(:hover, :focus-visible) [data-sheet]:nth-of-type(3) { transform: translate(0.1em, -3.5em) rotate(2deg); }",
          s + ":is(:hover, :focus-visible) [data-sheet]:nth-of-type(4) { transform: translate(1.7em, -2.4em) rotate(12deg); }",
          s + " [data-front] { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 0.15em; box-sizing: border-box; height: 7.7em; padding: 1em 1.15em; border-radius: 1em 0.2em 1em 1em; background: linear-gradient(170deg, " + light + ", " + fill + "); color: " + ink + "; transform-origin: 50% 100%; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3); transition: transform 480ms cubic-bezier(0.34, 1.3, 0.64, 1), box-shadow 480ms ease; }",
          s + " [data-front]::before { content: ''; position: absolute; right: 0; bottom: calc(100% - 1px); width: 8.6em; height: 0.95em; border-radius: 0 0.8em 0 0; background: " + light + "; clip-path: polygon(16% 0, 100% 0, 100% 100%, 0 100%); }",
          s + ":is(:hover, :focus-visible) [data-front] { transform: rotateX(-30deg); box-shadow: inset 0 1.2em 2em rgba(255, 255, 255, 0.16), 0 1.2em 2em -1em rgba(0, 0, 0, 0.55); }",
          s + " [data-front] b { font-size: 1.15em; font-weight: 700; line-height: 1.15; }",
          s + " [data-front] small { font-size: 0.78em; opacity: 0.75; }",
        ],
        html: '<div class="' + scope + '" tabindex="0" role="group" aria-label="' + text(settings, "label") + '"><div data-folder><span data-back></span><span data-sheet></span><span data-sheet></span><span data-sheet></span><span data-front><b>' + text(settings, "label") + '</b><small>' + text(settings, "caption") + '</small></span></div></div>',
      };
    },
  },
  "install-button": {
    kind: "button",
    component: "InstallProgressButton",
    settings: [
      { key: "label", kind: "text", initial: "Download" },
      { key: "done", kind: "text", initial: "Open" },
      variant("primary-500"),
      size,
      tone,
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const t = toneColor(settings);
      const done = "color-mix(in srgb, " + fill + " 22%, transparent)";
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-install-size { 0% { width: 10.5em; } 10%, 86% { width: 3.3em; background-color: transparent; } 96%, 100% { width: 10.5em; background-color: " + done + "; } }",
          "@keyframes coa-install-bob { from { transform: translateY(-0.12em); } to { transform: translateY(0.14em); } }",
          "@keyframes coa-install-arrow { 0%, 84% { opacity: 1; } 88%, 100% { opacity: 0; } }",
          "@keyframes coa-install-ring { 0%, 11% { opacity: 0; stroke-dashoffset: 1; } 13% { opacity: 1; } 84% { opacity: 1; stroke-dashoffset: 0; } 89%, 100% { opacity: 0; stroke-dashoffset: 0; } }",
          "@keyframes coa-install-done { 0%, 86% { opacity: 0; stroke-dashoffset: 1; } 95%, 100% { opacity: 1; stroke-dashoffset: 0; } }",
          "@keyframes coa-install-open { 0%, 91% { opacity: 0; transform: translateY(0.7em); } 100% { opacity: 1; transform: translateY(0); } }",
          "@keyframes coa-install-pulse { from { box-shadow: 0 0 0 0 color-mix(in srgb, " + fill + " 60%, transparent); } to { box-shadow: 0 0 0 0.9em transparent; } }",
          s + " { position: relative; display: inline-flex; align-items: center; gap: 0.75em; box-sizing: border-box; width: 10.5em; height: 3.3em; padding: 0.3em; overflow: hidden; border: 0.12em solid " + fill + "; border-radius: 999px; font-family: inherit; font-size: " + px(settings, 15) + "; font-weight: 650; color: " + t + "; cursor: pointer; user-select: none; transition: background-color 250ms ease; -webkit-tap-highlight-color: transparent; }",
          s + ":hover { background-color: color-mix(in srgb, " + fill + " 12%, transparent); }",
          s + ":has(input:checked) { animation: coa-install-size 3.6s cubic-bezier(0.65, 0, 0.35, 1) forwards; }",
          s + ":has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: 3px; }",
          s + " input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }",
          s + " [data-orb] { position: relative; display: grid; place-items: center; flex: none; width: 2.5em; height: 2.5em; border-radius: 50%; background: " + fill + "; color: " + ink + "; }",
          s + " [data-orb] svg { grid-area: 1 / 1; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }",
          s + " [data-arrow], " + s + " [data-done] { width: 1.3em; height: 1.3em; stroke-width: 2.2; }",
          s + " [data-done] path { stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0; }",
          s + " [data-ring] { width: 2.5em; height: 2.5em; stroke-width: 3; transform: rotate(-90deg); }",
          s + " [data-ring] circle { stroke-dasharray: 1; stroke-dashoffset: 1; opacity: 0; }",
          s + " [data-text], " + s + " [data-open] { white-space: nowrap; transition: opacity 200ms ease, transform 300ms ease; }",
          s + " [data-open] { position: absolute; left: 3.55em; opacity: 0; }",
          s + " input:checked ~ [data-orb] { animation: coa-install-pulse 900ms ease-out; }",
          s + " input:checked ~ [data-orb] [data-arrow] { animation: coa-install-bob 300ms ease-in-out 400ms 9 alternate, coa-install-arrow 3.6s linear forwards; }",
          s + " input:checked ~ [data-orb] [data-ring] circle { animation: coa-install-ring 3.6s linear forwards; }",
          s + " input:checked ~ [data-orb] [data-done] path { animation: coa-install-done 3.6s ease forwards; }",
          s + " input:checked ~ [data-text] { opacity: 0; transform: translateX(-0.6em); }",
          s + " input:checked ~ [data-open] { animation: coa-install-open 3.6s ease forwards; }",
          "@media (prefers-reduced-motion: reduce) { " + s + ":has(input:checked) { width: 10.5em; background-color: " + done + "; } " + s + " input:checked ~ [data-orb] [data-arrow] { opacity: 0; } " + s + " input:checked ~ [data-orb] [data-done] path { opacity: 1; stroke-dashoffset: 0; } " + s + " input:checked ~ [data-open] { opacity: 1; transform: none; } }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox" aria-label="' + text(settings, "label") + '">'
          + '<span data-orb aria-hidden="true">'
          + '<svg data-ring viewBox="0 0 44 44"><circle cx="22" cy="22" r="19.5" pathLength="1"></circle></svg>'
          + '<svg data-arrow viewBox="0 0 24 24"><path d="M12 4.8v11M7.2 11.4l4.8 4.8 4.8-4.8M6.4 19.6h11.2"></path></svg>'
          + '<svg data-done viewBox="0 0 24 24"><path pathLength="1" d="M6 12.6l4 4 8-9.2"></path></svg>'
          + '</span><span data-text>' + text(settings, "label") + '</span><span data-open aria-hidden="true">' + text(settings, "done") + '</span></label>',
      };
    },
  },
  "trace-switch": {
    kind: "switch",
    component: "TraceSwitch",
    settings: [
      { key: "label", kind: "text", initial: "Wi-Fi" },
      variant("primary-500"),
      size,
      { key: "on", kind: "boolean", initial: false },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      const path = '<path pathLength="100" d="' + TRACE_PATH + '"></path>';
      return {
        css: [
          s + " { position: relative; display: inline-block; box-sizing: border-box; width: 5.4em; height: 2.376em; border-radius: 999px; font-size: " + px(settings, 16) + "; background: #3a3c44; color: #f4f3ef; cursor: pointer; transition: background-color 450ms ease, color 450ms ease; -webkit-tap-highlight-color: transparent; }",
          s + ":has(input:checked) { background: " + fill + "; color: " + ink + "; }",
          s + ":has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: 4px; }",
          s + " input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: inherit; opacity: 0; cursor: pointer; }",
          s + " svg { display: block; width: 100%; height: 100%; overflow: visible; }",
          s + " path { fill: none; stroke: currentColor; stroke-width: 4; stroke-linecap: round; stroke-dasharray: 26.44 73.56; stroke-dashoffset: -73.56; transition: stroke-dashoffset 600ms cubic-bezier(0.65, 0, 0.35, 1); }",
          s + " path:first-child { opacity: 0.35; transition-delay: 90ms; }",
          s + " input:checked ~ svg path { stroke-dashoffset: -23.56; }",
          s + " circle { fill: currentColor; transition: transform 600ms cubic-bezier(0.34, 1.3, 0.64, 1) 100ms; }",
          s + " input:checked ~ svg circle { transform: translateX(56px); }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox" role="switch" aria-label="' + text(settings, "label") + '"' + (settings.on ? " checked" : "") + '><svg viewBox="0 0 100 44" aria-hidden="true">' + path + path + '<circle cx="22" cy="22" r="11"></circle></svg></label>',
      };
    },
  },
  "ai-switch": {
    kind: "switch",
    component: "AiSparkSwitch",
    settings: [
      { key: "label", kind: "text", initial: "AI assist" },
      variant("primary-500"),
      { key: "glow", kind: "select", values: VARIANT_VALUES, initial: "accent-400" },
      size,
      tone,
      { key: "on", kind: "boolean", initial: true },
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const { fill: glow } = colors(String(settings.glow));
      const t = toneColor(settings);
      const s = "." + scope;
      return {
        css: [
          "@property --coa-ai-turn { syntax: '<angle>'; inherits: false; initial-value: 0deg; }",
          "@keyframes coa-ai-spin { to { --coa-ai-turn: 360deg; } }",
          "@keyframes coa-ai-orbit { to { transform: rotate(360deg); } }",
          "@keyframes coa-ai-idle { 50% { opacity: 0.55; } }",
          s + " { position: relative; display: inline-flex; align-items: center; gap: 0.8em; font-family: inherit; font-size: " + px(settings, 16) + "; color: " + t + "; cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }",
          s + " input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }",
          s + " [data-track] { position: relative; isolation: isolate; flex: none; box-sizing: border-box; width: 4.6em; height: 2.5em; padding: 0.25em; border-radius: 999px; background: #15161b; box-shadow: inset 0 0.1em 0.3em rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.08); transition: background 400ms ease, box-shadow 400ms ease; }",
          s + " [data-track]::before { content: ''; position: absolute; z-index: -1; inset: -2px; border-radius: inherit; background: conic-gradient(from var(--coa-ai-turn), " + fill + ", " + glow + ", transparent 40% 60%, " + glow + ", " + fill + "); opacity: 0; transition: opacity 400ms ease; animation: coa-ai-spin 3s linear infinite; }",
          s + " [data-track]::after { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; background: inherit; }",
          s + " [data-knob] { position: relative; display: grid; place-items: center; width: 2em; height: 2em; border-radius: 50%; background: radial-gradient(circle at 35% 25%, #6b6e78, #3b3d45); box-shadow: inset 0 0.08em 0.1em rgba(255, 255, 255, 0.35), 0 0.2em 0.4em rgba(0, 0, 0, 0.5); transition: transform 550ms cubic-bezier(0.6, -0.2, 0.3, 1.3), background 400ms ease; }",
          s + " [data-knob] svg { width: 1.05em; height: 1.05em; fill: #d9dae0; transition: transform 550ms cubic-bezier(0.6, -0.2, 0.3, 1.3), fill 300ms ease; animation: coa-ai-idle 2.6s ease-in-out infinite; }",
          s + " [data-orbit] { position: absolute; inset: -0.25em; border-radius: 50%; opacity: 0; pointer-events: none; transition: opacity 300ms ease; animation: coa-ai-orbit 2.4s linear infinite; }",
          s + " [data-orbit]::before { content: ''; position: absolute; top: 0; left: 50%; width: 0.22em; height: 0.22em; margin-left: -0.11em; border-radius: 50%; background: " + glow + "; box-shadow: 0 0 0.4em " + glow + "; }",
          s + " [data-orbit]:nth-of-type(2) { inset: -0.45em; animation-duration: 3.4s; animation-direction: reverse; }",
          s + " [data-orbit]:nth-of-type(3) { inset: -0.1em; animation-duration: 1.8s; animation-delay: -0.6s; }",
          s + " input:checked + [data-track] { background: radial-gradient(120% 140% at 80% 0%, color-mix(in srgb, " + glow + " 40%, transparent), transparent 62%), #121318; box-shadow: inset 0 0.1em 0.3em rgba(0, 0, 0, 0.5), 0 0.6em 1.4em -0.6em " + glow + "; }",
          s + " input:checked + [data-track]::before { opacity: 0.9; }",
          s + " input:checked + [data-track] [data-knob] { transform: translateX(2.1em); background: radial-gradient(circle at 35% 25%, color-mix(in srgb, " + fill + ", #ffffff 35%), " + fill + "); }",
          s + " input:checked + [data-track] svg { fill: " + ink + "; transform: rotate(90deg) scale(1.1); animation: none; }",
          s + " input:checked + [data-track] [data-orbit] { opacity: 1; }",
          s + ":has(input:focus-visible) [data-track] { outline: 2px solid " + fill + "; outline-offset: 4px; }",
          s + " [data-copy] { display: grid; line-height: 1.25; }",
          s + " [data-copy] b { font-weight: 650; }",
          s + " [data-copy] small { grid-area: 2 / 1; font-size: 0.75em; opacity: 0.65; transition: opacity 300ms ease, color 300ms ease; }",
          s + " [data-on] { opacity: 0 !important; }",
          s + " input:checked ~ [data-copy] [data-off] { opacity: 0; }",
          s + " input:checked ~ [data-copy] [data-on] { opacity: 1 !important; color: color-mix(in srgb, " + glow + " 70%, " + t + "); }",
        ],
        html: '<label class="' + scope + '"><input type="checkbox" role="switch" aria-label="' + text(settings, "label") + '"' + (settings.on ? " checked" : "") + '>'
          + '<span data-track aria-hidden="true"><span data-knob><i data-orbit></i><i data-orbit></i><i data-orbit></i><svg viewBox="0 0 24 24"><path d="' + SPARK_PATH + '"></path></svg></span></span>'
          + '<span data-copy><b>' + text(settings, "label") + '</b><small data-off aria-hidden="true">Off</small><small data-on aria-hidden="true">On</small></span></label>',
      };
    },
  },
  "iso-loader": {
    kind: "loader",
    component: "IsoCubeLoader",
    settings: [loaderLabel, variant("primary-500"), size],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-iso-lift { 0%, 55%, 100% { transform: translateY(0); } 27% { transform: translateY(-14px); } }",
          s + " { display: inline-grid; place-items: center; font-size: " + px(settings, 16) + "; }",
          s + " svg { width: 5.4em; height: auto; overflow: visible; }",
          s + " polygon { stroke-width: 0.6; stroke-linejoin: round; }",
          s + " [data-face='top'] { fill: color-mix(in srgb, " + fill + ", #ffffff 40%); stroke: color-mix(in srgb, " + fill + ", #ffffff 40%); }",
          s + " [data-face='left'] { fill: " + fill + "; stroke: " + fill + "; }",
          s + " [data-face='right'] { fill: color-mix(in srgb, " + fill + ", #000000 30%); stroke: color-mix(in srgb, " + fill + ", #000000 30%); }",
          s + " [data-cube] { animation: coa-iso-lift 1.6s cubic-bezier(0.45, 0, 0.35, 1) infinite; }",
          s + " [data-cube]:nth-of-type(3) { animation-delay: 0.4s; }",
          s + " [data-cube]:nth-of-type(4) { animation-delay: 0.8s; }",
          s + " [data-cube]:nth-of-type(2) { animation-delay: 1.2s; }",
        ],
        html: status(scope, settings, '<svg viewBox="20 2 80 84" aria-hidden="true">' + isoCube(60, 30) + isoCube(42.68, 40) + isoCube(77.32, 40) + isoCube(60, 50) + '</svg>'),
      };
    },
  },
  "sand-timer": {
    kind: "loader",
    component: "SandTimerLoader",
    settings: [loaderLabel, variant("secondary-400"), size, { key: "duration", kind: "select", values: ["1.6s", "2.4s", "3.2s"], initial: "2.4s" }],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const s = "." + scope;
      const duration = ["1.6s", "2.4s", "3.2s"].includes(String(settings.duration)) ? String(settings.duration) : "2.4s";
      return {
        css: [
          "@keyframes coa-sand-flip { 0%, 78% { transform: rotate(0deg); } 100% { transform: rotate(180deg); } }",
          "@keyframes coa-sand-drain { 0% { transform: translateY(0); } 75%, 100% { transform: translateY(18px); } }",
          "@keyframes coa-sand-fill { 0% { transform: translateY(16px); } 75%, 100% { transform: translateY(0); } }",
          "@keyframes coa-sand-stream { 0% { opacity: 0; } 4%, 70% { opacity: 1; } 75%, 100% { opacity: 0; } }",
          "@keyframes coa-sand-flow { to { stroke-dashoffset: 0; } }",
          s + " { display: inline-grid; place-items: center; font-size: " + px(settings, 16) + "; }",
          s + " svg { width: 2.6em; height: 3.9em; overflow: visible; animation: coa-sand-flip " + duration + " cubic-bezier(0.65, 0, 0.35, 1) infinite; }",
          s + " [data-cap] { fill: " + fill + "; }",
          s + " [data-glass] { fill: rgba(255, 255, 255, 0.06); stroke: color-mix(in srgb, " + fill + ", #ffffff 55%); stroke-width: 1.6; stroke-linejoin: round; }",
          s + " [data-top-clip] { clip-path: url(#" + scope + "-t); }",
          s + " [data-bottom-clip] { clip-path: url(#" + scope + "-b); }",
          s + " [data-sand] { fill: " + fill + "; }",
          s + " [data-top-clip] [data-sand] { animation: coa-sand-drain " + duration + " linear infinite; }",
          s + " [data-bottom-clip] [data-sand] { animation: coa-sand-fill " + duration + " linear infinite; }",
          s + " [data-stream] { stroke: " + fill + "; stroke-width: 1.4; stroke-linecap: round; stroke-dasharray: 2 2; stroke-dashoffset: 4; animation: coa-sand-stream " + duration + " linear infinite, coa-sand-flow 400ms linear infinite; }",
        ],
        html: status(scope, settings, '<svg viewBox="0 0 40 60" aria-hidden="true"><defs>'
          + '<clipPath id="' + scope + '-t"><path d="M10 6C10 19 18 24 18 30H22C22 24 30 19 30 6Z"></path></clipPath>'
          + '<clipPath id="' + scope + '-b"><path d="M18 30C18 36 10 41 10 54H30C30 41 22 36 22 30Z"></path></clipPath></defs>'
          + '<g data-top-clip><rect data-sand x="8" y="13" width="24" height="18"></rect></g>'
          + '<g data-bottom-clip><rect data-sand x="8" y="38" width="24" height="16"></rect></g>'
          + '<line data-stream x1="20" y1="30" x2="20" y2="53"></line>'
          + '<path data-glass d="M10 6C10 19 18 24 18 30C18 36 10 41 10 54H30C30 41 22 36 22 30C22 24 30 19 30 6Z"></path>'
          + '<rect data-cap x="5" y="2" width="30" height="4" rx="2"></rect><rect data-cap x="5" y="54" width="30" height="4" rx="2"></rect></svg>'),
      };
    },
  },
  "ripple-grid": {
    kind: "loader",
    component: "RippleDotLoader",
    settings: [loaderLabel, variant("accent-400"), size, { key: "origin", kind: "select", values: ["center", "corner"], initial: "center" }, { key: "grid", kind: "select", values: ["3", "4"], initial: "4" }],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const s = "." + scope;
      const n = settings.grid === "3" ? 3 : 4;
      const center = settings.origin !== "corner";
      const cells = Array.from({ length: n * n }, (_, i) => {
        const x = i % n;
        const y = Math.floor(i / n);
        const d = center ? Math.hypot(x - (n - 1) / 2, y - (n - 1) / 2) : x + y;
        const delay = (d * (center ? 0.24 : 0.12)).toFixed(2);
        const mix = Math.max(38, Math.round(100 - d * (center ? 22 : 10)));
        return s + " i:nth-child(" + (i + 1) + ") { animation-delay: " + delay + "s; background: color-mix(in srgb, " + fill + " " + mix + "%, #ffffff); }";
      });
      return {
        css: [
          "@keyframes coa-ripple-dot { 0%, 70%, 100% { transform: scale(0.35); opacity: 0.35; } 28% { transform: scale(1); opacity: 1; } }",
          s + " { display: inline-grid; grid-template-columns: repeat(" + n + ", 0.85em); gap: 0.5em; font-size: " + px(settings, 16) + "; }",
          s + " i { width: 0.85em; height: 0.85em; border-radius: 50%; opacity: 0.35; transform: scale(0.35); animation: coa-ripple-dot 1.6s ease-in-out infinite; }",
          ...cells,
        ],
        html: status(scope, settings, '<i></i>'.repeat(n * n)),
      };
    },
  },
  "snake-grid": {
    kind: "loader",
    component: "SnakeGridLoader",
    settings: [loaderLabel, variant("primary-400"), size, { key: "path", kind: "select", values: ["serpentine", "spiral"], initial: "serpentine" }],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const s = "." + scope;
      const order = settings.path === "spiral" ? [0, 1, 2, 5, 8, 7, 6, 3, 4] : [0, 1, 2, 5, 4, 3, 6, 7, 8];
      return {
        css: [
          "@keyframes coa-snake-step { 0% { opacity: 1; transform: scale(1); border-radius: 22%; box-shadow: 0 0 0.6em " + fill + "; } 35%, 100% { opacity: 0.15; transform: scale(0.55); border-radius: 50%; box-shadow: none; } }",
          s + " { display: inline-grid; grid-template-columns: repeat(3, 0.95em); gap: 0.32em; font-size: " + px(settings, 18) + "; }",
          s + " i { width: 0.95em; height: 0.95em; border-radius: 50%; background: " + fill + "; opacity: 0.15; transform: scale(0.55); animation: coa-snake-step 1.8s linear infinite; }",
          ...order.map((cell, step) => s + " i:nth-child(" + (cell + 1) + ") { animation-delay: " + (step * 0.2).toFixed(1) + "s; }"),
        ],
        html: status(scope, settings, '<i></i>'.repeat(9)),
      };
    },
  },
  "hop-block": {
    kind: "loader",
    component: "HopBlockLoader",
    settings: [loaderLabel, variant("secondary-500"), size, { key: "face", kind: "boolean", initial: true }],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const s = "." + scope;
      return {
        css: [
          "@keyframes coa-hop { 0% { transform: translateY(0.22em) scale(1.18, 0.82) rotate(0deg); animation-timing-function: ease-out; } 15% { transform: translateY(-0.1em) scale(0.92, 1.08) rotate(0deg); animation-timing-function: ease-out; } 50% { transform: translateY(-1.9em) scale(1) rotate(-180deg); animation-timing-function: ease-in; } 85% { transform: translateY(0) scale(1) rotate(-360deg); } 100% { transform: translateY(0.22em) scale(1.18, 0.82) rotate(-360deg); } }",
          "@keyframes coa-hop-shadow { 0%, 100% { transform: scaleX(1.1); opacity: 0.9; } 50% { transform: scaleX(0.45); opacity: 0.3; } }",
          "@keyframes coa-hop-dust { 0% { opacity: 0.9; transform: translate(0, 0) scale(1); } 25%, 100% { opacity: 0; transform: translate(var(--dx), -0.35em) scale(0.3); } }",
          "@keyframes coa-hop-blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }",
          s + " { position: relative; display: inline-block; width: 4em; height: 5em; font-size: " + px(settings, 16) + "; }",
          s + " [data-block] { position: absolute; left: 50%; bottom: 1em; width: 2.4em; height: 2.4em; margin-left: -1.2em; border-radius: 30%; background: linear-gradient(160deg, color-mix(in srgb, " + fill + ", #ffffff 25%), " + fill + "); box-shadow: inset 0 0.12em 0 rgba(255, 255, 255, 0.3); animation: coa-hop 1s infinite; }",
          s + " [data-eye] { position: absolute; top: 38%; width: 0.28em; height: 0.38em; border-radius: 50%; background: " + ink + "; animation: coa-hop-blink 3s infinite; }",
          s + " [data-eye]:first-child { left: 30%; }",
          s + " [data-eye]:last-child { right: 30%; }",
          s + " [data-shadow] { position: absolute; left: 50%; bottom: 0.55em; width: 2.6em; height: 0.35em; margin-left: -1.3em; border-radius: 50%; background: color-mix(in srgb, " + fill + " 45%, transparent); animation: coa-hop-shadow 1s ease-in-out infinite; }",
          s + " [data-dust] { position: absolute; left: 50%; bottom: 0.8em; width: 0.32em; height: 0.32em; margin-left: -0.16em; border-radius: 50%; background: color-mix(in srgb, " + fill + " 70%, #ffffff); opacity: 0; animation: coa-hop-dust 1s ease-out infinite; }",
          s + " [data-dust]:nth-of-type(3) { --dx: -1.4em; }",
          s + " [data-dust]:nth-of-type(4) { --dx: 1.4em; }",
        ],
        html: status(scope, settings, '<span data-block>' + (settings.face ? '<i data-eye></i><i data-eye></i>' : '') + '</span><span data-shadow></span><span data-dust></span><span data-dust></span>'),
      };
    },
  },
  "glass-segmented": {
    kind: "segmented control",
    component: "GlassSegmented",
    settings: [
      { key: "options", kind: "text", initial: "Monthly, Yearly, Lifetime" },
      variant("primary-400"),
      size,
      tone,
    ],
    build(settings, colors, scope) {
      const t = toneColor(settings);
      const s = "." + scope;
      const options = parseOptions(settings.options, ["Monthly", "Yearly", "Lifetime"]);
      const { family, step } = variantParts(settings.variant);
      const start = Math.max(0, FAMILIES.indexOf(family as typeof FAMILIES[number]));
      const tints = options.map((_, i) => colors(FAMILIES[(start + i) % FAMILIES.length] + "-" + step));
      return {
        css: [
          s + " { position: relative; isolation: isolate; display: inline-grid; grid-auto-flow: column; grid-auto-columns: 1fr; box-sizing: border-box; padding: 0.3em; border-radius: 1.1em; font-family: inherit; font-size: " + px(settings, 14) + "; background: color-mix(in srgb, " + t + " 7%, transparent); box-shadow: inset 0 1px 0 color-mix(in srgb, " + t + " 18%, transparent), inset 0 -1px 0 rgba(0, 0, 0, 0.25), 0 0.6em 1.4em -0.6em rgba(0, 0, 0, 0.5); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }",
          hidden(s),
          s + " label { position: relative; z-index: 1; display: grid; place-items: center; min-width: 5.2em; padding: 0.75em 1.2em; border-radius: 0.85em; font-weight: 600; letter-spacing: 0.01em; color: color-mix(in srgb, " + t + " 62%, transparent); cursor: pointer; white-space: nowrap; transition: color 300ms ease; -webkit-tap-highlight-color: transparent; }",
          s + " label:hover { color: " + t + "; }",
          s + " [data-glider] { position: absolute; z-index: 0; top: 0.3em; bottom: 0.3em; left: 0.3em; width: calc((100% - 0.6em) / " + options.length + "); border-radius: 0.85em; transition: transform 550ms cubic-bezier(0.3, 1.6, 0.5, 0.9), background 400ms ease, box-shadow 400ms ease; }",
          s + " [data-glider]::after { content: ''; position: absolute; top: 1px; left: 18%; right: 18%; height: 1px; border-radius: 1px; background: rgba(255, 255, 255, 0.7); }",
          ...tints.flatMap(({ fill, ink }, i) => [
            s + ":has(label:nth-of-type(" + (i + 1) + ") input:checked) [data-glider] { transform: translateX(" + i * 100 + "%); background: linear-gradient(150deg, color-mix(in srgb, " + fill + " 55%, transparent), " + fill + "); box-shadow: 0 0 1.1em color-mix(in srgb, " + fill + " 45%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.4); }",
            s + " label:nth-of-type(" + (i + 1) + "):has(input:checked) { color: " + ink + "; }",
            s + " label:nth-of-type(" + (i + 1) + "):has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: -0.15em; }",
          ]),
        ],
        html: '<div class="' + scope + '" role="radiogroup" aria-label="' + escapeHtml(options.join(" / ")) + '">'
          + options.map((option, i) => '<label><input type="radio" name="' + scope + '"' + (i === 0 ? " checked" : "") + '><span>' + escapeHtml(option) + '</span></label>').join("")
          + '<i data-glider aria-hidden="true"></i></div>',
      };
    },
  },
  "pop-rating": {
    kind: "radio group",
    component: "PopRating",
    settings: [
      { key: "label", kind: "text", initial: "Rating" },
      variant("accent-400"),
      { key: "shape", kind: "select", values: ["star", "heart", "bolt"], initial: "star" },
      { key: "value", kind: "select", values: ["0", "1", "2", "3", "4", "5"], initial: "3" },
      size,
    ],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const s = "." + scope;
      const shape = RATING_SHAPES[String(settings.shape)] ?? RATING_SHAPES.star;
      const value = Number(settings.value) || 0;
      const labels = [5, 4, 3, 2, 1].map(n => '<label><input type="radio" name="' + scope + '" value="' + n + '" aria-label="' + n + ' / 5"' + (n === value ? " checked" : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + shape + '"></path></svg></label>').join("");
      return {
        css: [
          "@keyframes coa-rate-breathe { 50% { stroke-opacity: 0.45; } }",
          "@keyframes coa-rate-pop { 0% { transform: scale(0.4) rotate(-14deg); } 60% { transform: scale(1.25) rotate(6deg); } 100% { transform: scale(1) rotate(0deg); } }",
          "@keyframes coa-rate-ring { 0% { opacity: 0.9; transform: scale(0.6); } 100% { opacity: 0; transform: scale(1.6); } }",
          s + " { display: inline-flex; flex-direction: row-reverse; gap: 0.35em; font-size: " + px(settings, 16) + "; }",
          hidden(s),
          s + " label { position: relative; display: grid; place-items: center; border-radius: 0.45em; cursor: pointer; -webkit-tap-highlight-color: transparent; }",
          s + " label::after { content: ''; position: absolute; inset: 0.1em; border-radius: 50%; box-shadow: 0 0 0 0.12em " + fill + "; opacity: 0; pointer-events: none; }",
          s + " svg { width: 2em; height: 2em; overflow: visible; fill: transparent; stroke: #8a8d96; stroke-width: 1.6; stroke-linejoin: round; transition: fill 250ms ease, stroke 250ms ease, transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1); animation: coa-rate-breathe 3.2s ease-in-out infinite; }",
          s + " label:hover svg, " + s + " label:hover ~ label svg { stroke: " + fill + "; transform: scale(1.08); }",
          s + " label:has(input:checked) svg, " + s + " label:has(input:checked) ~ label svg { fill: " + fill + "; stroke: " + fill + "; animation: coa-rate-pop 500ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }",
          s + " label:has(input:checked)::after { animation: coa-rate-ring 550ms ease-out; }",
          ...[5, 4, 3, 2, 1].map((n, i) => s + " label:nth-of-type(" + (i + 1) + ") svg { animation-delay: " + (n - 1) * 45 + "ms; }"),
          s + " label:has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: 2px; }",
        ],
        html: '<div class="' + scope + '" role="radiogroup" aria-label="' + text(settings, "label") + '">' + labels + '</div>',
      };
    },
  },
  "beam-radio": {
    kind: "radio group",
    component: "BeamRadioList",
    settings: [
      { key: "options", kind: "text", initial: "Free, Basic, Premium" },
      variant("secondary-400"),
      size,
      tone,
    ],
    build(settings, colors, scope) {
      const { fill } = colors(String(settings.variant));
      const t = toneColor(settings);
      const s = "." + scope;
      const options = parseOptions(settings.options, ["Free", "Basic", "Premium"]);
      return {
        css: [
          s + " { position: relative; display: inline-flex; flex-direction: column; padding-left: 1.1em; font-family: inherit; font-size: " + px(settings, 16) + "; }",
          hidden(s),
          s + " [data-rail] { position: absolute; z-index: 0; top: 0; bottom: 0; left: 0.3em; width: 2px; background: linear-gradient(180deg, transparent, color-mix(in srgb, " + t + " 20%, transparent) 20% 80%, transparent); }",
          s + " [data-node] { position: absolute; top: 0; left: 50%; display: grid; place-items: center; width: 0.6em; height: calc(100% / " + options.length + "); margin-left: -0.3em; transition: transform 550ms cubic-bezier(0.3, 1.6, 0.5, 0.9); }",
          s + " [data-node]::before { content: ''; width: 0.32em; height: 46%; border-radius: 1em; background: " + fill + "; box-shadow: 0 0 0.5em " + fill + ", 0 0 1.2em color-mix(in srgb, " + fill + " 60%, transparent); }",
          s + " [data-node]::after { content: ''; position: absolute; top: 18%; bottom: 18%; left: 50%; width: 9em; border-radius: 0 0.6em 0.6em 0; background: linear-gradient(90deg, color-mix(in srgb, " + fill + " 24%, transparent), transparent); pointer-events: none; }",
          s + " label { position: relative; z-index: 1; display: flex; align-items: center; padding: 0.85em 1.2em 0.85em 0.6em; font-weight: 600; color: color-mix(in srgb, " + t + " 50%, transparent); cursor: pointer; transition: color 300ms ease, transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1); -webkit-tap-highlight-color: transparent; }",
          s + " label:hover { color: color-mix(in srgb, " + t + " 82%, transparent); }",
          s + " label:has(input:checked) { color: color-mix(in srgb, " + fill + " 70%, " + t + "); transform: translateX(0.3em); }",
          s + " label:has(input:focus-visible) { outline: 2px solid " + fill + "; outline-offset: -0.2em; border-radius: 0.5em; }",
          ...options.map((_, i) => s + ":has(label:nth-of-type(" + (i + 1) + ") input:checked) [data-node] { transform: translateY(" + i * 100 + "%); }"),
        ],
        html: '<div class="' + scope + '" role="radiogroup" aria-label="' + escapeHtml(options.join(" / ")) + '"><span data-rail aria-hidden="true"><i data-node></i></span>'
          + options.map((option, i) => '<label><input type="radio" name="' + scope + '"' + (i === 0 ? " checked" : "") + '><span>' + escapeHtml(option) + '</span></label>').join("")
          + '</div>',
      };
    },
  },
  "peek-tooltip": {
    kind: "tooltip",
    component: "PeekTooltipButton",
    settings: [
      { key: "label", kind: "text", initial: "Hover me" },
      { key: "hover", kind: "text", initial: "Hello!" },
      { key: "tip", kind: "text", initial: "Copied to clipboard" },
      variant("primary-500"),
      size,
      tone,
    ],
    build(settings, colors, scope) {
      const { fill, ink } = colors(String(settings.variant));
      const t = toneColor(settings);
      const s = "." + scope;
      const tipBg = "color-mix(in srgb, " + fill + " 32%, #111216)";
      return {
        css: [
          "@keyframes coa-peek-wobble { 0% { rotate: 0deg; } 30% { rotate: -6deg; } 60% { rotate: 4deg; } 80% { rotate: -1.5deg; } 100% { rotate: 0deg; } }",
          s + " { position: relative; display: inline-grid; place-items: center; box-sizing: border-box; min-width: 9em; height: 3.2em; padding: 0 1.4em; border: 0.12em solid " + fill + "; border-radius: 0.7em; background: transparent; color: " + t + "; font-family: inherit; font-size: " + px(settings, 16) + "; font-weight: 650; letter-spacing: 0.02em; cursor: pointer; transition: background-color 350ms cubic-bezier(0.23, 1, 0.32, 1), color 350ms ease, box-shadow 350ms ease; -webkit-tap-highlight-color: transparent; }",
          s + ":is(:hover, :focus-visible) { background: " + fill + "; color: " + ink + "; box-shadow: 0 0.6em 1.2em -0.5em color-mix(in srgb, " + fill + " 70%, #000000); }",
          s + ":focus-visible { outline: 2px solid " + fill + "; outline-offset: 3px; }",
          s + " [data-roll] { display: grid; overflow: hidden; height: 1.3em; line-height: 1.3em; }",
          s + " [data-roll] > span { grid-area: 1 / 1; white-space: nowrap; transition: transform 450ms cubic-bezier(0.34, 1.4, 0.64, 1); }",
          s + " [data-roll] > span:last-child { transform: translateY(110%); }",
          s + ":is(:hover, :focus-visible) [data-roll] > span:first-child { transform: translateY(-110%); }",
          s + ":is(:hover, :focus-visible) [data-roll] > span:last-child { transform: translateY(0); }",
          s + " [data-tip] { position: absolute; left: 50%; bottom: 100%; margin-bottom: 0.75em; padding: 0.45em 0.8em; border-radius: 0.55em; background: " + tipBg + "; color: #f4f3ef; font-size: 0.82em; font-weight: 500; letter-spacing: 0; white-space: nowrap; opacity: 0; transform: translate(-50%, 1.8em) scale(0.4); transform-origin: 50% 100%; pointer-events: none; box-shadow: 0 0.6em 1.2em -0.4em rgba(0, 0, 0, 0.55); transition: opacity 250ms ease, transform 450ms cubic-bezier(0.34, 1.56, 0.64, 1); }",
          s + " [data-tip]::after { content: ''; position: absolute; top: 100%; left: 50%; margin-left: -0.4em; border: 0.4em solid transparent; border-top-color: " + tipBg + "; }",
          s + ":is(:hover, :focus-visible) [data-tip] { opacity: 1; transform: translate(-50%, 0) scale(1); animation: coa-peek-wobble 600ms ease 150ms; }",
        ],
        html: '<button type="button" class="' + scope + '"><span data-tip role="tooltip">' + text(settings, "tip") + '</span><span data-roll><span>' + text(settings, "label") + '</span><span aria-hidden="true">' + text(settings, "hover") + '</span></span></button>',
      };
    },
  },
};

export function isHomage(id: LibraryItemId): id is HomageId {
  return id in HOMAGE;
}

export function homageSources(id: HomageId, settings: ComponentOptions, colors: Colors, scope: string, ko: boolean): HomageBuild {
  const def = HOMAGE[id];
  const built = def.build(settings, colors, scope, ko);
  const css = built.css.join("\n") + "\n" + reduced("." + scope);
  const js = def.mount ? "const mount = " + def.mount.toString() + ";\ndocument.querySelectorAll('." + scope + "').forEach(root => {\n  if (root.dataset.coaReady) return;\n  root.dataset.coaReady = 'true';\n  mount(root);\n});" : "";
  return { css, html: built.html, js };
}

const JSX_ATTRS: Record<string, string> = {
  class: "className", for: "htmlFor", tabindex: "tabIndex", checked: "defaultChecked",
  "stroke-width": "strokeWidth", "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray", "fill-rule": "fillRule", "clip-rule": "clipRule", spellcheck: "spellCheck", autocomplete: "autoComplete",
};
const VOID = new Set(["input", "br", "img", "hr"]);

// Converts the small, controlled markup above into JSX for the React export.
export function htmlToJsx(html: string) {
  return html.replace(/<([a-zA-Z]+)((?:\s+[a-zA-Z-:]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g, (match, tag?: string, attrs?: string, _self?: string, textNode?: string) => {
    if (textNode !== undefined) return textNode.replace(/[{}]/g, c => '{"' + c + '"}');
    const converted = (attrs ?? "").replace(/\s+([a-zA-Z-:]+)(?:="([^"]*)")?/g, (_all, name: string, value?: string) => {
      const key = JSX_ATTRS[name] ?? name;
      return value === undefined ? " " + key : " " + key + '="' + value + '"';
    });
    return "<" + tag + converted + (VOID.has(tag!.toLowerCase()) ? " />" : ">");
  });
}
