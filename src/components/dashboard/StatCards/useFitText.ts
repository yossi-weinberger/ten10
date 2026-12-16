import { useLayoutEffect, type RefObject } from "react";

export const MIN_FIT_FONT_PX = 12;

/**
 * Font size (px) for text of `textWidth` rendered at `baseFontPx`, so it fits
 * `availableWidth`. Returns `baseFontPx` when it already fits, never below
 * `minFontPx`.
 */
export function fitFontSize(
  textWidth: number,
  availableWidth: number,
  baseFontPx: number,
  minFontPx: number = MIN_FIT_FONT_PX,
): number {
  if (!(textWidth > 0) || !(availableWidth > 0) || !(baseFontPx > 0)) {
    return baseFontPx;
  }
  if (textWidth <= availableWidth) return baseFontPx;
  // Small safety margin for sub-pixel rounding.
  const scaled = baseFontPx * (availableWidth / textWidth) * 0.99;
  const floored = Math.floor(scaled * 100) / 100;
  return Math.max(Math.min(minFontPx, baseFontPx), floored);
}

/**
 * Shrinks the element behind `textRef` only when `finalText` does not fit its
 * container (`containerRef`). `finalText` is the final formatted value; it is
 * measured in a hidden copy, so count-up animation frames do not affect the
 * size. Re-measures on container resize and after web fonts load.
 */
export function useFitText(
  containerRef: RefObject<HTMLElement | null>,
  textRef: RefObject<HTMLElement | null>,
  finalText: string,
  active: boolean = true,
): void {
  useLayoutEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    const el = textRef.current;
    if (!container || !el) return;

    const measure = () => {
      // Measure at the stylesheet size so the result does not depend on a
      // size applied earlier.
      el.style.removeProperty("font-size");
      const baseFontPx = parseFloat(getComputedStyle(el).fontSize);
      const probe = el.cloneNode(false) as HTMLElement;
      probe.textContent = finalText;
      probe.setAttribute("aria-hidden", "true");
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      probe.style.removeProperty("font-size");
      container.appendChild(probe);
      const textWidth = probe.getBoundingClientRect().width;
      container.removeChild(probe);
      const next = fitFontSize(textWidth, container.clientWidth, baseFontPx);
      if (next < baseFontPx) el.style.setProperty("font-size", `${next}px`, "important");
    };

    measure();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => measure());
      observer.observe(container);
    }
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [containerRef, textRef, finalText, active]);
}
