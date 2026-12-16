import { Suspense, useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { BrandSpinner } from "@/components/brand/BrandSpinner";
import { GuideArticle } from "@/components/guides/GuideArticle";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { GuideTarget } from "@/lib/guides/registry";

interface GuideHelpSheetProps {
  target: GuideTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Element to refocus when the sheet closes (the control that opened it). */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /**
   * Stable "?" trigger used when the opener unmounted (the tooltip's "full explanation"
   * button) or was never focused (a click that left focus on <body>).
   */
  fallbackFocusRef?: RefObject<HTMLElement | null>;
}

/** Quote a CSS attribute selector value; CSS.escape is missing in some test DOMs. */
function attributeValue(value: string) {
  return value.replace(/["\\]/g, "\\$&");
}

function GuideTitle({
  target,
  as: Title,
  Description,
}: {
  target: GuideTarget;
  as: typeof SheetTitle | typeof DrawerTitle;
  Description: typeof SheetDescription | typeof DrawerDescription;
}) {
  const { t } = useTranslation("guides");
  return (
    <>
      <Title className="text-xl">{t(`articles.${target.slug}.title`)}</Title>
      <Description>{t(`articles.${target.slug}.summary`)}</Description>
    </>
  );
}

function LoadingBody({ label }: { label: string }) {
  return (
    <div className="flex justify-center py-10" role="status" aria-label={label}>
      <BrandSpinner className="h-10 w-10" />
    </div>
  );
}

/**
 * A guide opened from a form ("?" → "להסבר המלא"): a side sheet on wide screens, a drawer on
 * phones. It never navigates, so a half-filled form stays as it was. The variant is locked while
 * open (ui-component-guidelines.md §11). `guides` is a lazy namespace, hence the local Suspense.
 */
export function GuideHelpSheet({
  target,
  open,
  onOpenChange,
  returnFocusRef,
  fallbackFocusRef,
}: GuideHelpSheetProps) {
  const focusOnOpen = (event: Event) => {
    // Runs after this sheet's focus scope is active, so a parent dialog's focus trap (which
    // pulls focus back and lets Tab walk its fields) no longer interferes.
    event.preventDefault();
    const content = event.currentTarget as HTMLElement;
    const section = target?.section
      ? content.querySelector<HTMLElement>(
          `[data-guide-section="${attributeValue(target.section)}"]`,
        )
      : null;
    (section ?? content).focus({ preventScroll: true });
  };

  const restoreFocusOnClose = (event: Event) => {
    // Without a Sheet/Drawer trigger, Radix would drop focus on <body>.
    const opener = returnFocusRef?.current;
    const fallback = fallbackFocusRef?.current;
    const restoreTo =
      opener?.isConnected && opener !== document.body
        ? opener
        : fallback?.isConnected
          ? fallback
          : null;
    if (restoreTo) {
      event.preventDefault();
      restoreTo.focus({ preventScroll: true });
    }
  };

  const { t, i18n } = useTranslation("common");
  const isSmallNow = useMediaQuery("(max-width: 767px)");
  const [useDrawer, setUseDrawer] = useState(isSmallNow);
  const dir = i18n.dir();

  useEffect(() => {
    if (open) return;
    // Same deferral as ResponsiveConfirmationDialog: update only while closed.
    const timeoutId = window.setTimeout(() => setUseDrawer(isSmallNow), 0);
    return () => window.clearTimeout(timeoutId);
  }, [isSmallNow, open]);

  if (!target) return null;
  const loading = <LoadingBody label={t("labels.loading")} />;

  if (useDrawer) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
        <DrawerContent
          dir={dir}
          onOpenAutoFocus={focusOnOpen}
          onCloseAutoFocus={restoreFocusOnClose}
        >
          <Suspense fallback={loading}>
            <DrawerHeader className="text-start sm:text-start">
              <GuideTitle target={target} as={DrawerTitle} Description={DrawerDescription} />
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <GuideArticle slug={target.slug} focusSection={target.section} />
            </div>
          </Suspense>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        dir={dir}
        className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-lg"
        // Radix would focus (and select) the first input, e.g. a calculator amount below the
        // fold; focus the ?s= section instead, or the sheet itself.
        onOpenAutoFocus={focusOnOpen}
        onCloseAutoFocus={restoreFocusOnClose}
      >
        <Suspense fallback={loading}>
          <SheetHeader className="pe-8 text-start sm:text-start">
            <GuideTitle target={target} as={SheetTitle} Description={SheetDescription} />
          </SheetHeader>
          <GuideArticle slug={target.slug} focusSection={target.section} />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}
