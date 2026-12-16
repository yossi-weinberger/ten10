import { useTranslation } from "react-i18next";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGuideHelp } from "@/components/guides/useGuideHelp";
import type { GuideTarget } from "@/lib/guides/registry";
import { cn } from "@/lib/utils";

interface GuideHelpButtonProps {
  target: GuideTarget;
  /** Analytics id of the screen element, e.g. "type". */
  field: string;
  /** Key under `help.labels` in guides.json. */
  labelKey: "types" | "openingBalance" | "import";
  className?: string;
}

/**
 * A small "book" button that opens a guide in the help sheet, without leaving the screen.
 * The book icon keeps it apart from PageTourButton's "?", which starts a guided tour.
 * Renders nothing until the lazy `guides` namespace has loaded (no Suspense in forms).
 */
export function GuideHelpButton(props: GuideHelpButtonProps) {
  const { ready } = useTranslation("guides", { useSuspense: false });
  return ready ? <GuideHelpButtonReady {...props} /> : null;
}

function GuideHelpButtonReady({ target, field, labelKey, className }: GuideHelpButtonProps) {
  const { t } = useTranslation("guides");
  const { openGuide, guideSheet } = useGuideHelp();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn(
          "h-9 gap-1.5 px-2 text-muted-foreground hover:text-foreground max-md:h-11",
          className
        )}
        onClick={() => openGuide(target, field)}
      >
        <BookOpen className="h-4 w-4" aria-hidden="true" />
        {t(`help.labels.${labelKey}`)}
      </Button>
      {guideSheet}
    </>
  );
}
