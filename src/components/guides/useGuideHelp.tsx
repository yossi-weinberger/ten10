import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GuideHelpSheet } from "@/components/guides/GuideHelpSheet";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import type { GuideTarget } from "@/lib/guides/registry";

/**
 * When `element` sits in a flag tooltip (the touch path: "?" opens the tooltip, whose
 * "full explanation" button opens the guide), returns that flag's "?" trigger, found through
 * the tooltip's own aria-describedby id. The tooltip button unmounts with the tooltip.
 */
function tooltipTriggerOf(element: Element | null): HTMLElement | null {
  const tooltipId = element
    ?.closest("[data-radix-popper-content-wrapper]")
    ?.querySelector('[role="tooltip"][id]')?.id;
  if (!tooltipId) return null;
  const trigger = [
    ...document.querySelectorAll<HTMLElement>("[aria-describedby]"),
  ].find((candidate) =>
    candidate.getAttribute("aria-describedby")?.split(/\s+/).includes(tooltipId),
  );
  return trigger ?? null;
}

/** A pointerdown older than this is not the press that opened the guide. */
const FRESH_PRESS_MS = 2000;

/**
 * One help sheet per form: `openGuide(target, field)` opens it and records `form_help_clicked`.
 * Callers show their help buttons only once `useTranslation("guides", { useSuspense: false })`
 * is ready, which also loads the namespace, so the sheet opens without a wait.
 */
export function useGuideHelp(): {
  openGuide: (target: GuideTarget, field: string) => void;
  guideSheet: ReactNode;
} {
  /** The control that had focus when the sheet was opened; focus returns to it on close. */
  const returnFocusRef = useRef<HTMLElement | null>(null);
  /** Stable "?" trigger to use when the opener is gone (tooltip button) or was never focused. */
  const fallbackFocusRef = useRef<HTMLElement | null>(null);
  /** Button pressed last, for clicks that do not move focus (e.g. Safari). */
  const lastPressedRef = useRef<HTMLElement | null>(null);
  /** Time of the last pointerdown, to tell a fresh press from a stale one. */
  const lastPressedAtRef = useRef(0);
  /**
   * "?" trigger of the tooltip pressed last, resolved on pointerdown. A touch tap on the
   * tooltip's "full explanation" button moves focus into it, which closes the tooltip and
   * drops the "?" trigger's aria-describedby before the click opens the guide.
   */
  const pressedTooltipTriggerRef = useRef<HTMLElement | null>(null);
  const [target, setTarget] = useState<GuideTarget | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Capture phase on the document: the tooltip content is portaled, and the "?" buttons
    // live outside the sheet, so a wrapper handler would not see these presses.
    const onPointerDown = (event: PointerEvent) => {
      const pressed =
        event.target instanceof Element ? event.target.closest("button") : null;
      lastPressedRef.current = pressed;
      lastPressedAtRef.current = performance.now();
      const tooltipTrigger = tooltipTriggerOf(pressed);
      if (tooltipTrigger) pressedTooltipTriggerRef.current = tooltipTrigger;
      else if (!pressed?.closest("[data-radix-popper-content-wrapper]"))
        pressedTooltipTriggerRef.current = null;
    };
    const onKeyDown = () => {
      lastPressedRef.current = null;
      lastPressedAtRef.current = 0;
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  const openGuide = useCallback((next: GuideTarget, field: string) => {
    trackProductEvent("form_help_clicked", {
      field,
      target_slug: next.slug,
      target_section: next.section ?? null,
    });
    trackProductEvent("guide_viewed", {
      guide_slug: next.slug,
      section_id: next.section ?? null,
      source: "form_help",
    });
    // openGuide runs inside the click/key handler, so the pressed button is still mounted.
    // Fresh: recorded by a pointerdown, not cleared by a key press, and recent enough that it
    // belongs to the click that opened the guide.
    const pressedIsFresh =
      lastPressedAtRef.current > 0 &&
      performance.now() - lastPressedAtRef.current < FRESH_PRESS_MS;
    const pressed =
      pressedIsFresh && lastPressedRef.current?.isConnected ? lastPressedRef.current : null;
    lastPressedRef.current = null;
    lastPressedAtRef.current = 0;
    const active = document.activeElement;
    const focused =
      active instanceof HTMLElement && active !== document.body ? active : null;
    // A mouse click does not always move focus (e.g. desktop Safari, or when the modal
    // keeps focus on its autofocused input), so the pressed button is the real opener.
    // The tooltip's "full explanation" button unmounts, so the tooltip path keeps its fallback.
    const pressedTrigger =
      pressed && !pressed.closest("[data-radix-popper-content-wrapper]") ? pressed : null;
    const opener = pressedTrigger ?? focused;
    returnFocusRef.current = opener;
    const pressedTooltipTrigger = pressedTooltipTriggerRef.current;
    pressedTooltipTriggerRef.current = null;
    const fromTooltip =
      pressed?.closest("[data-radix-popper-content-wrapper]") &&
      pressedTooltipTrigger?.isConnected
        ? pressedTooltipTrigger
        : null;
    fallbackFocusRef.current =
      tooltipTriggerOf(opener) ?? tooltipTriggerOf(pressed) ?? fromTooltip ?? pressed;
    setTarget(next);
    setOpen(true);
  }, []);

  return {
    openGuide,
    guideSheet: (
      <GuideHelpSheet
        target={target}
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={returnFocusRef}
        fallbackFocusRef={fallbackFocusRef}
      />
    ),
  };
}
