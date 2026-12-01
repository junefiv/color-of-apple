// Reads the builder's rendered artboards for a Pro export: strips editor chrome, keeps only the CSS
// the page uses and the live palette tokens. The deliverable itself is built on the server.

// Editing chrome drawn inside the artboard that has no place in a published page.
const CHROME = [".lb-node-label", ".lb-insert-before", ".lb-drop-line", ".lb-drop-placeholder", ".lb-page-add-row", ".lb-page-add", ".lb-start", ".lb-resize", ".lb-resize-size",
  ".lb-pad-box", ".lb-margin-box", ".lb-margin-handle", ".lb-container-guide", ".lb-overlay-chips", ".lb-side-zone"];
const EDIT_ATTRS = ["contenteditable", "draggable", "data-drop", "data-removing", "data-image-over", "spellcheck"];

export function cleanArtboard(viewport: Element): HTMLElement {
  const clone = viewport.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(CHROME.join(",")).forEach(el => el.remove());
  for (const el of [clone, ...clone.querySelectorAll<HTMLElement>("*")]) {
    EDIT_ATTRS.forEach(attr => el.removeAttribute(attr));
    el.classList.remove("is-selected");
    if (el.getAttribute("tabindex") === "-1") el.removeAttribute("tabindex");
  }
  // Empty image slots carry "drag an image here" hints meant for the editor; the slot itself stays.
  const walker = clone.ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  const hints: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.includes("끌어다 놓")) hints.push(n as Text);
  for (const hint of hints) {
    const parent = hint.parentElement; hint.remove();
    // A hint wrapper left holding only its icon goes too.
    if (parent && parent !== clone && !parent.textContent?.trim() && [...parent.children].every(c => c.tagName.toLowerCase() === "svg")) parent.remove();
  }
  // The artboard is a fixed-size, scaled screen; the exported page flows at the reader's width.
  clone.style.transform = ""; clone.style.width = "100%"; clone.style.height = "auto"; clone.style.overflow = "visible";
  return clone;
}

// Links set on layers (node.links) and in Markdown (data-href) become real anchors, and section
// anchors become ids. The desktop and phone copies both sit in the exported page, so the phone copy
// gets its own id prefix and its in-page links follow it. Site paths become relative to `path`, so
// an exported folder of pages also opens straight from disk.
type LinkNode = { id: string; kind: string; anchor?: string; links?: Record<string, string>; details?: Record<string, string>; children: LinkNode[] };
const shortHash = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const findNode = (nodes: LinkNode[], id: string): LinkNode | undefined => { for (const n of nodes) { if (n.id === id) return n; const f = findNode(n.children, id); if (f) return f; } };
function partOf(el: HTMLElement, key: string): HTMLElement | null {
  const own = (list: Iterable<HTMLElement>) => [...list].filter(x => x.closest("[data-id]") === el);
  const menu = key.match(/^menu:(\d+)$/);
  if (menu) { const li = own(el.querySelectorAll<HTMLElement>(".hd-nav > li, .hd-snav > li"))[Number(menu[1])]; return (li?.firstElementChild as HTMLElement | null) ?? li ?? null; }
  if (key.includes(":") && key.split(":").length > 2) return null;
  const direct = own(el.querySelectorAll<HTMLElement>(`[data-edit="${key}"]`))[0];
  if (direct) return direct;
  if (key === "primary" || key === "secondary") { const box = own(el.querySelectorAll<HTMLElement>('[data-edit="buttons"]'))[0]; return (box?.children[key === "primary" ? 0 : 1] as HTMLElement | undefined) ?? null; }
  return null;
}
// Outside links in a published site carry no search ranking (nofollow, ugc: links written by users),
// so building pages here is no way to farm backlinks; they also open apart from the site.
export const OUTSIDE_REL = "nofollow ugc noopener noreferrer";
export function applyLinks(root: HTMLElement, nodes: LinkNode[], resolve: (href: string) => string, idPrefix = "") {
  const doc = root.ownerDocument;
  const fix = (href: string) => href.startsWith("#") ? `#${idPrefix}${href.slice(1)}` : resolve(href);
  const wrap = (target: Element, href: string) => {
    if (target.closest("a")) return;
    const a = doc.createElement("a");
    a.href = fix(href); a.className = "coa-link";
    if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = OUTSIDE_REL; }
    target.parentNode?.insertBefore(a, target); a.appendChild(target);
  };
  for (const el of root.querySelectorAll<HTMLElement>("[data-id]")) {
    const node = findNode(nodes, el.dataset.id ?? "");
    if (!node) continue;
    if (node.anchor) el.id = `${idPrefix}${node.anchor}`;
    for (const [key, href] of Object.entries(node.links ?? {})) {
      const part = partOf(el, key);
      if (!part) continue;
      wrap(part.querySelector(".bk-btn, .bk-link, .dk-callout-cta, .hd-cta, .bk-play") ?? part, href);
    }
    // Detail modals open by :target: the part links to its modal, the modal's × links back.
    for (const key of Object.keys(node.details ?? {})) {
      const modal = [...el.querySelectorAll<HTMLElement>(`.coa-modal[data-detail="${key}"]`)].find(m => m.closest("[data-id]") === el);
      if (!modal) continue;
      const id = `${idPrefix}d-${shortHash(`${node.id}:${key}`)}`;
      modal.id = id; modal.removeAttribute("aria-hidden");
      const close = modal.querySelector(".coa-modal-close");
      if (close) { const a = doc.createElement("a"); a.href = "#"; a.className = close.className; a.setAttribute("aria-label", "닫기"); a.textContent = "×"; close.replaceWith(a); }
      const part = node.links?.[key] ? null : partOf(el, key);
      const target = part ? part.querySelector(".bk-btn, .bk-link, .dk-callout-cta") ?? part : null;
      if (target && !target.closest("a")) { const a = doc.createElement("a"); a.href = `#${id}`; a.className = "coa-link"; target.parentNode?.insertBefore(a, target); a.appendChild(target); }
    }
  }
  for (const span of root.querySelectorAll<HTMLElement>(".mdv-a[data-href]")) {
    const a = doc.createElement("a");
    const href = span.dataset.href ?? "";
    if (!/^(\/|#|https?:|mailto:|tel:)/.test(href)) { span.removeAttribute("data-href"); continue; }
    a.href = fix(href); a.className = span.className;
    if (/^https?:/.test(href)) { a.target = "_blank"; a.rel = OUTSIDE_REL; }
    a.append(...span.childNodes); span.replaceWith(a);
  }
  // Headings inside Markdown carry ids for the table of contents; the phone copy prefixes them too.
  if (idPrefix) for (const h of root.querySelectorAll<HTMLElement>(".mdv [id]")) h.id = `${idPrefix}${h.id}`;
}

// The exported page keeps the builder's two scope classes so rules written under them still apply.
export const SCOPE_CLASSES = ["matchu-preview", "layout-builder"];
export function usedClasses(roots: Element[]): Set<string> {
  const names = new Set<string>(SCOPE_CLASSES);
  for (const root of roots) for (const el of [root, ...root.querySelectorAll("*")]) el.classList.forEach(c => names.add(c));
  return names;
}

// A style rule is kept when every class it names appears in the export (so `.a .b` needs both),
// and rules that name no class at all (element resets, :root) are kept as they are.
export function selectorUses(selector: string, classes: Set<string>): boolean {
  return selector.split(",").some(part => {
    const found = [...part.replace(/:(not|is|where|has)\([^)]*\)/g, "").matchAll(/\.((?:\\.|[\w-])+)/g)].map(m => m[1].replace(/\\(.)/g, "$1"));
    return found.every(name => classes.has(name));
  });
}

export function collectCss(sheets: Iterable<CSSStyleSheet>, classes: Set<string>): string {
  const out: string[] = [];
  const walk = (rules: CSSRuleList): string[] => {
    const kept: string[] = [];
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) { if (selectorUses(rule.selectorText, classes)) kept.push(rule.cssText); }
      else if (rule instanceof CSSFontFaceRule) continue; // Font files live on the app's origin; the page falls back to system fonts.
      else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) {
        const inner = walk((rule as CSSGroupingRule).cssRules);
        if (!inner.length) continue;
        const head = rule.cssText.slice(0, rule.cssText.indexOf("{")).trim();
        kept.push(`${head}{${inner.join("")}}`);
      } else kept.push(rule.cssText);
    }
    return kept;
  };
  for (const sheet of sheets) {
    try { out.push(...walk(sheet.cssRules)); } catch { /* Cross-origin sheets can't be read; they are not ours. */ }
  }
  return out.join("\n");
}

// Top-level layers become separate components in the React export; the name follows the kind.
export function sectionNames(nodes: { id: string; kind: string }[]): Map<string, string> {
  const seen = new Map<string, number>(), names = new Map<string, string>();
  for (const n of nodes) {
    const base = n.kind.replace(/(^|[-_])(\w)/g, (_, __, c: string) => c.toUpperCase()).replace(/[^A-Za-z0-9]/g, "") || "Section";
    const count = (seen.get(base) ?? 0) + 1; seen.set(base, count);
    names.set(n.id, count === 1 ? base : `${base}${count}`);
  }
  return names;
}

const DATA_IMAGE = /data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/g;

// Everything the server needs to build an export: markup per device with top-level layers marked,
// the CSS that markup uses, the palette tokens, and each image once (referenced as coa-image:N).
export function captureExport({ stage, platform, doc, title, resolve = href => href }: { stage: HTMLElement; platform: "web" | "app"; doc: { nodes: LinkNode[] }; title: string; resolve?: (href: string) => string }) {
  const read = (device: "desktop" | "mobile") => stage.querySelector(`.lb-viewport[data-device=${device}]`);
  const mobileView = read("mobile"), desktopView = platform === "web" ? read("desktop") : null;
  if (!mobileView) return null;
  const names = sectionNames(doc.nodes);
  const prepare = (view: Element, prefix: string) => {
    const el = cleanArtboard(view);
    applyLinks(el, doc.nodes, resolve, prefix);
    el.querySelectorAll<HTMLElement>("[data-id]").forEach(node => { const name = names.get(node.dataset.id ?? ""); if (name) node.dataset.coaSection = name; });
    return el;
  };
  const mobileEl = prepare(mobileView, desktopView ? "m-" : ""), desktopEl = desktopView ? prepare(desktopView, "") : null;
  const theme = stage.closest<HTMLElement>(".matchu-preview");
  const tokens: Record<string, string> = {};
  if (theme) for (let i = 0; i < theme.style.length; i++) { const key = theme.style[i]; if (key.startsWith("--")) tokens[key] = theme.style.getPropertyValue(key).trim(); }
  const images: string[] = [];
  const ref = (text: string) => text.replace(DATA_IMAGE, src => { let i = images.indexOf(src); if (i < 0) { i = images.length; images.push(src); } return `coa-image:${i}`; });
  return {
    platform, title, tokens,
    font: `${getComputedStyle(mobileView).fontFamily}, system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`,
    css: ref(collectCss(Array.from(document.styleSheets), usedClasses(desktopEl ? [mobileEl, desktopEl] : [mobileEl]))),
    mobile: ref(mobileEl.outerHTML), desktop: desktopEl ? ref(desktopEl.outerHTML) : undefined,
    doc: JSON.parse(ref(JSON.stringify(doc))) as unknown, images,
  };
}
