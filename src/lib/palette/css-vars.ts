import { contrastRatio } from "@/lib/color-engine/color-utils";
import { categoricalToCssVariables } from "./categorical";
import { dataVisualizationCssVariables } from "./data-viz";
import { secondaryRoleCssVariables } from "./secondary-role";
import type { PaletteTokens } from "./types";

export function paletteTokensToCssVariables(tokens: PaletteTokens): Record<string, string> {
  const accentText =
    contrastRatio(tokens.core.accent, tokens.backgroundAndSurface.background) >= 4.5
      ? tokens.core.accent
      : tokens.text.link;

  return {
    ...placementCssVariables(tokens),
    "--color-primary-default": tokens.core.primary,
    ...secondaryRoleCssVariables(tokens),
    "--color-accent-default": tokens.core.accent,
    "--color-surface-default": tokens.core.surface,
    "--color-primary-on": tokens.core.onPrimary,
    "--color-secondary-on": tokens.core.onSecondary,
    "--color-accent-on": tokens.core.onAccent,
    "--color-primary-subtle": tokens.core.primarySubtle,

    "--color-bg-canvas": tokens.backgroundAndSurface.background,
    "--color-bg-subtle": tokens.backgroundAndSurface.subtleBackground,
    "--color-surface-raised": tokens.backgroundAndSurface.raisedSurface,
    "--color-surface-overlay": tokens.backgroundAndSurface.overlaySurface,

    "--color-text-primary": tokens.text.primary,
    "--color-text-secondary": tokens.text.secondary,
    "--color-text-tertiary": tokens.text.tertiary,
    "--color-text-disabled": tokens.text.disabled,
    "--color-text-inverse": tokens.text.inverse,
    "--color-link": tokens.text.link,
    "--color-text-link": tokens.text.link,

    "--color-border-subtle": tokens.border.subtle,
    "--color-border-default": tokens.border.default,
    "--color-border-strong": tokens.border.strong,
    "--color-border-focus": tokens.border.focus,

    "--color-success": tokens.status.success,
    "--color-success-default": tokens.status.success,
    "--color-success-surface": tokens.status.successSurface,
    "--color-success-text": tokens.system.statuses.success.text,
    "--color-warning": tokens.status.warning,
    "--color-warning-default": tokens.status.warning,
    "--color-warning-surface": tokens.status.warningSurface,
    "--color-warning-text": tokens.system.statuses.warning.text,
    "--color-danger": tokens.status.danger,
    "--color-danger-default": tokens.status.danger,
    "--color-danger-surface": tokens.status.dangerSurface,
    "--color-danger-text": tokens.system.statuses.danger.text,
    "--color-info": tokens.status.info,
    "--color-info-default": tokens.status.info,
    "--color-info-surface": tokens.status.infoSurface,
    "--color-info-text": tokens.system.statuses.info.text,
    "--color-success-on": tokens.status.onSuccess,
    "--color-warning-on": tokens.status.onWarning,
    "--color-danger-on": tokens.status.onDanger,
    "--color-info-on": tokens.status.onInfo,

    "--color-primary-hover": tokens.interaction.primaryHover,
    "--color-primary-pressed": tokens.interaction.primaryPressed,
    "--color-primary-selected": tokens.interaction.primarySelected,
    "--color-interaction-primary-hover": tokens.interaction.primaryHover,
    "--color-interaction-primary-pressed": tokens.interaction.primaryPressed,
    "--color-interaction-primary-selected": tokens.interaction.primarySelected,
    "--color-interaction-selected": tokens.interaction.primarySelected,
    "--color-interaction-secondary-hover": tokens.interaction.secondaryHover,
    "--color-interaction-secondary-pressed": tokens.interaction.secondaryPressed,
    "--color-neutral-hover": tokens.interaction.neutralHover,
    "--color-neutral-pressed": tokens.interaction.neutralPressed,
    "--color-interaction-hover": tokens.interaction.neutralHover,
    "--color-interaction-pressed": tokens.interaction.neutralPressed,
    "--color-interaction-neutral-hover": tokens.interaction.neutralHover,
    "--color-interaction-neutral-pressed": tokens.interaction.neutralPressed,
    "--color-focus-ring": tokens.interaction.focusRing,
    "--color-interaction-focus": tokens.interaction.focusRing,
    "--color-interaction-focus-ring": tokens.interaction.focusRing,
    "--color-interaction-disabled": tokens.interaction.disabledSurface,
    "--color-interaction-disabled-bg": tokens.interaction.disabledSurface,
    "--color-interaction-disabled-border": tokens.interaction.disabledBorder,
    "--color-interaction-disabled-fg": tokens.text.disabled,
    "--color-border-disabled": tokens.interaction.disabledBorder,

    "--color-primary-text": tokens.text.link,
    "--color-primary-border": tokens.border.focus,
    "--color-accent-subtle": tokens.system.actions.accent.selected,
    "--color-accent-text": tokens.system.actions.accent.selectedText,
    ...dataVisualizationCssVariables(tokens),
    ...categoricalToCssVariables(tokens.system.categorical),
    ...Object.fromEntries(Object.entries(tokens.system.actions).flatMap(([role, action]) => Object.entries(action).map(([state, hex]) => [`--action-${role}-${state.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`, hex]))),
    ...Object.fromEntries(Object.entries(tokens.system.statuses).flatMap(([role, status]) => Object.entries(status).map(([state, hex]) => [`--color-${role}-${state.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`, hex]))),
    "--color-accent-hover": tokens.system.actions.accent.hover,
    "--color-accent-pressed": tokens.system.actions.accent.pressed,
    "--color-primary-on-hover": tokens.system.actions.primary.onHover,
    "--color-primary-on-pressed": tokens.system.actions.primary.onPressed,
    "--color-secondary-on-hover": tokens.system.actions.secondary.onHover,
    "--color-secondary-on-pressed": tokens.system.actions.secondary.onPressed,
    "--color-accent-on-hover": tokens.system.actions.accent.onHover,
    "--color-accent-on-pressed": tokens.system.actions.accent.onPressed,
  };
}

/**
 * Placement tokens following ai_surfer_club's own role labels (docs/adaptive-color-system.md, "Element mapping"):
 * 베이스 = 배경·벽·상단 바, 메인 = 제목·메뉴, 포인트 = 작은 오브제·짧은 문구·빛·채운 CTA 버튼.
 */
export function placementCssVariables(tokens: PaletteTokens): Record<string, string> {
  const { primary, accent } = tokens.system.actions;
  // The page's one filled CTA takes 포인트, unless text cannot be read on it in some state; then 메인 keeps it usable.
  const readable = (a: typeof accent) => contrastRatio(a.on, a.default) >= 4.5 && contrastRatio(a.onHover, a.hover) >= 4.5 && contrastRatio(a.onPressed, a.pressed) >= 4.5;
  const cta = readable(accent) ? accent : primary;
  // Big text on a 베이스 band is 메인 when it holds 3:1 there (large-text minimum); otherwise the band's own text color.
  const baseTitle = contrastRatio(tokens.core.primary, tokens.core.secondary) >= 3 ? tokens.core.primary : tokens.core.onSecondary;
  // Emphasized words on a 베이스 band are 포인트 when it holds 3:1 there; otherwise the band's title color.
  const baseEm = contrastRatio(tokens.core.accent, tokens.core.secondary) >= 3 ? tokens.core.accent : baseTitle;
  return {
    "--color-cta-default": cta.default, "--color-cta-hover": cta.hover, "--color-cta-pressed": cta.pressed,
    "--color-cta-on": cta.on, "--color-cta-on-hover": cta.onHover, "--color-cta-on-pressed": cta.onPressed,
    "--color-base-title": baseTitle,
    "--color-base-em": baseEm,
    // Page titles on the neutral page: 메인, moved only as far as needed to read at 4.5:1.
    "--color-title": tokens.text.link,
  };
}

export function applyPaletteTokens(
  tokens: PaletteTokens,
  target: HTMLElement = document.documentElement,
) {
  for (const [name, value] of Object.entries(paletteTokensToCssVariables(tokens))) {
    target.style.setProperty(name, value);
  }
}
