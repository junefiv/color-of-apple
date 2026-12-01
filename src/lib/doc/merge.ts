import { allFields, type Config } from "../block-schema";
import { specOf } from "../blocks";
import type { LayoutNode } from "../page-layout";
import { syncNavMenu, type SiteDocument, type SitePage } from "../site";

// A sync rebuilds the site from the document, then lays the new words onto the existing design:
// sections are matched by their source id, keep their layer id, layout, colors and style choices,
// and take only content (text, lists, links) from the new build. Images the person dropped in stay
// when the document has none. Layers the person added by hand keep their place.

const CONTENT: Record<string, string[]> = {
  hero: ["eyebrow", "title", "body", "primary", "secondary", "image"],
  cards: ["eyebrow", "title", "desc", "more", "items"],
  cta: ["eyebrow", "title", "text", "primary", "secondary"],
  footer: ["logoText", "info", "legal", "copyright"],
  header: ["logoText", "items"],
};
const isImageKey = (key: string) => /image|cover|poster|logoImage/i.test(key);

function keepImages(oldValue: unknown, newValue: unknown, key: string): unknown {
  if (isImageKey(key) && typeof newValue === "string") return newValue || (typeof oldValue === "string" ? oldValue : "");
  if (Array.isArray(newValue) && Array.isArray(oldValue)) return newValue.map((item, i) => item && typeof item === "object" && oldValue[i] && typeof oldValue[i] === "object"
    ? Object.fromEntries(Object.entries(item as Config).map(([k, v]) => [k, keepImages((oldValue[i] as Config)[k], v, k)])) : item);
  return newValue;
}

function mergeNode(old: LayoutNode, next: LayoutNode): LayoutNode {
  // The header's menu is rebuilt from the document, so its old menu links go with the old items.
  const kept = Object.fromEntries(Object.entries(old.links ?? {}).filter(([k]) => !(old.kind === "header" && k.startsWith("menu:"))));
  const merged: LayoutNode = { ...old, name: next.name, src: next.src, anchor: next.anchor, links: { ...kept, ...next.links } };
  if (!Object.keys(merged.links ?? {}).length) delete merged.links;
  if (!merged.anchor) delete merged.anchor;
  // Detail text comes from the document like the rest of the words.
  if (next.details) merged.details = next.details; else delete merged.details;
  const spec = specOf(old.kind);
  if (spec && old.block && next.block) {
    const content = allFields(spec).filter(f => ["text", "list", "image"].includes(f.type)).map(f => f.key);
    merged.block = { ...old.block, ...Object.fromEntries(content.filter(k => k in next.block!).map(k => [k, keepImages(old.block![k], next.block![k], k)])) };
    return merged;
  }
  const key = old.kind as keyof typeof CONTENT;
  const oldConfig = (old as Record<string, unknown>)[key] as Config | undefined, nextConfig = (next as Record<string, unknown>)[key] as Config | undefined;
  if (CONTENT[key] && oldConfig && nextConfig) {
    (merged as Record<string, unknown>)[key] = { ...oldConfig, ...Object.fromEntries(CONTENT[key].filter(k => k in nextConfig).map(k => [k, keepImages(oldConfig[k], nextConfig[k], k)])) };
  }
  return merged;
}

// `redraw` (the "다른 배치 보기" reroll) takes the new design for document sections, keeping only the
// shared header and footer as they are; a sync keeps every section's design.
export function mergeNodes(oldNodes: LayoutNode[], nextNodes: LayoutNode[], redraw = false): LayoutNode[] {
  const oldBySrc = new Map(oldNodes.filter(n => n.src).map(n => [n.src!.id, n]));
  const result = nextNodes.map(n => {
    const old = n.src ? oldBySrc.get(n.src.id) : undefined;
    if (!old) return n;
    if (redraw && n.kind !== "header" && n.kind !== "footer") return { ...n, id: old.id };
    // Same shape: keep the design. A new shape (the rules or the person's pick changed it): new layer, same id.
    return old.kind === n.kind ? mergeNode(old, n) : { ...n, id: old.id };
  });
  // Hand-made layers go back after the imported layer that preceded them.
  oldNodes.forEach((n, i) => {
    if (n.src) return;
    let anchor: string | undefined;
    for (let j = i - 1; j >= 0 && !anchor; j--) if (oldNodes[j].src) anchor = oldNodes[j].src!.id;
    const at = anchor ? result.findIndex(r => r.src?.id === anchor) : -1;
    result.splice(at + 1, 0, n);
  });
  return result;
}

export function mergeSite(old: SiteDocument, next: SiteDocument, redraw = false): SiteDocument {
  const oldByRef = new Map(old.pages.filter(p => p.ref).map(p => [p.ref!, p]));
  const idMap = new Map<string, string>();
  const pages: SitePage[] = next.pages.map(p => {
    const prev = p.ref ? oldByRef.get(p.ref) : undefined;
    if (!prev) return p;
    idMap.set(p.id, prev.id);
    return { ...p, id: prev.id, nav: p.nav, layout: { ...prev.layout, nodes: mergeNodes(prev.layout.nodes, p.layout.nodes, redraw) } };
  }).map(p => ({ ...p, parent: p.parent ? idMap.get(p.parent) ?? p.parent : null }));
  // Pages made by hand stay; pages whose document page is gone are dropped.
  const manual = old.pages.filter(p => !p.ref && !pages.some(n => n.path === p.path));
  let site: SiteDocument = { ...next, name: old.name || next.name, pages: [...pages, ...manual.map(p => ({ ...p, parent: p.parent && [...pages, ...manual].some(x => x.id === p.parent) ? p.parent : null }))] };
  // Hand-made pages shown in the menu get their menu items back on the rebuilt header.
  for (const p of manual) if (p.nav) site = syncNavMenu(site, p.id);
  return site;
}
