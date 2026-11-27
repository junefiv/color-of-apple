import { blockSpecs } from "./blocks";
import { applyBlockPreset, withBlockDefaults } from "./block-schema";
import { applyCardsPreset, cardsPresets, withCardsDefaults } from "./cards-config";
import { applyCtaPreset, ctaPresets, withCtaDefaults } from "./cta-config";
import { applyFloatingPreset, floatingPresets, withFloatingDefaults } from "./floating-config";
import { applyFooterPreset, footerPresets, withFooterDefaults } from "./footer-config";
import { applyHeaderPreset, defaultHeader, headerPresets, withHeaderDefaults, type HeaderConfig, type HeaderMobileMenu } from "./header-config";
import { applyHeroPreset, heroPresets, withHeroDefaults } from "./hero-config";
import type { LayoutKind, LayoutNode } from "./page-layout";

// Styles each component offers. Applying one reshapes structure and color but keeps the user's own
// copy (see each apply*Preset). The builder's style picker and the page recipes both read this.
export type PresetOption = { key: string; name: string; note: string };
export type PresetSet = { title: string; presets: PresetOption[]; apply: (n: LayoutNode, key: string, menu: HeaderMobileMenu) => LayoutNode };

// Older saved headers lack later options; every read goes through the defaults.
export const headerOf = (node: LayoutNode, menu: HeaderMobileMenu): HeaderConfig => withHeaderDefaults(node.header ?? defaultHeader(menu), menu);

const byKey = <T extends PresetOption>(list: T[], key: string) => list.find(p => p.key === key)!;

export const presetSets: Partial<Record<LayoutKind, PresetSet>> = {
  header: { title: "헤더", presets: headerPresets, apply: (n, key, menu) => ({ ...n, header: applyHeaderPreset(headerOf(n, menu), byKey(headerPresets, key)) }) },
  hero: { title: "히어로", presets: heroPresets, apply: (n, key) => ({ ...n, hero: applyHeroPreset(withHeroDefaults(n.hero), byKey(heroPresets, key)) }) },
  cards: { title: "카드 섹션", presets: cardsPresets, apply: (n, key) => ({ ...n, cards: applyCardsPreset(withCardsDefaults(n.cards), byKey(cardsPresets, key)) }) },
  cta: { title: "CTA", presets: ctaPresets, apply: (n, key) => ({ ...n, cta: applyCtaPreset(withCtaDefaults(n.cta), byKey(ctaPresets, key)) }) },
  footer: { title: "푸터", presets: footerPresets, apply: (n, key) => ({ ...n, footer: applyFooterPreset(withFooterDefaults(n.footer), byKey(footerPresets, key)) }) },
  floating: { title: "플로팅 버튼", presets: floatingPresets, apply: (n, key) => ({ ...n, floating: applyFloatingPreset(withFloatingDefaults(n.floating), byKey(floatingPresets, key)) }) },
  ...Object.fromEntries(blockSpecs.map(spec => [spec.kind, { title: spec.name, presets: spec.presets,
    apply: (n: LayoutNode, key: string) => ({ ...n, block: applyBlockPreset(spec, withBlockDefaults(spec, n.block), byKey(spec.presets, key)) }) }])),
};
