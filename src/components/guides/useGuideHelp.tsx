import { useCallback, useRef, useState, type ReactNode } from "react";
import { GuideHelpSheet } from "@/components/guides/GuideHelpSheet";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import type { GuideTarget } from "@/lib/guides/registry";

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
  const [target, setTarget] = useState<GuideTarget | null>(null);
  const [open, setOpen] = useState(false);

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
    const active = document.activeElement;
    returnFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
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
      />
    ),
  };
}
