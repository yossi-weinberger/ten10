import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "framer-motion";
import { usePlatform } from "@/contexts/PlatformContext";
import { FormattedText } from "@/components/halacha/FormattedText";
import { AssistantActionsOverview } from "@/components/guides/AssistantActionsOverview";
import { GuideRichText } from "@/components/guides/GuideRichText";
import { MaaserChomeshGuide } from "@/components/guides/MaaserChomeshGuide";
import { TransactionTypesGuide } from "@/components/guides/TransactionTypesGuide";
import {
  getGuide,
  visibleSections,
  type GuideSection,
  type GuideSlug,
} from "@/lib/guides/registry";
import { cn } from "@/lib/utils";

const HIGHLIGHT_MS = 2500;

// "+100", "−10%": a signed number flips in RTL text unless isolated as LTR. The ₪ stays
// outside, so it sits where the app shows it ("₪ 105.50").
const AMOUNT = /([+−]?\d[\d,]*%?)/;
function withLtrAmounts(text: string) {
  return text.split(AMOUNT).map((part, index) =>
    index % 2 === 1 ? (
      <bdi key={index} dir="ltr">
        {part}
      </bdi>
    ) : (
      part
    ),
  );
}

const toneClass: Record<NonNullable<GuideSection["tone"]>, string> = {
  // Same colours as the halacha InfoSection callouts.
  highlight:
    "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/20 dark:text-blue-100",
  important:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-100",
};

interface GuideArticleProps {
  slug: GuideSlug;
  /** Section to scroll to and highlight (the `?s=` deep link). */
  focusSection?: string;
}

/** An article's intro and sections. The title is rendered by the page or the help sheet. */
export function GuideArticle({ slug, focusSection }: GuideArticleProps) {
  const { t, i18n } = useTranslation("guides");
  const { platform } = usePlatform();
  const shouldReduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  const guide = getGuide(slug);
  const sections = visibleSections(guide, platform);
  const hasFocusSection =
    !!focusSection && sections.some((section) => section.id === focusSection);

  useEffect(() => {
    if (!hasFocusSection) return;
    const element = containerRef.current?.querySelector<HTMLElement>(
      `[data-guide-section="${focusSection}"]`,
    );
    if (!element) return;
    // scrollIntoView finds the right scroller: the app's main container or the help sheet.
    element.scrollIntoView({
      behavior: shouldReduceMotion ? "auto" : "smooth",
      block: "start",
    });
    // Keyboard and screen-reader users land there too (buttons are focusable; sections get tabIndex -1).
    element.focus({ preventScroll: true });
    setHighlighted(focusSection);
    const timeoutId = window.setTimeout(
      () => setHighlighted(null),
      HIGHLIGHT_MS,
    );
    return () => window.clearTimeout(timeoutId);
  }, [focusSection, hasFocusSection, shouldReduceMotion]);

  // Plain sections form one divided list; a toned section is a callout between lists.
  const groups: GuideSection[][] = [];
  for (const section of sections) {
    const last = groups[groups.length - 1];
    if (!section.tone && last && !last[0].tone) last.push(section);
    else groups.push([section]);
  }

  // A how-to numbers its plain sections in reading order (callouts are not steps).
  const stepNumbers = new Map<string, number>();
  if (guide.kind === "steps") {
    for (const section of sections) {
      if (!section.tone) stepNumbers.set(section.id, stepNumbers.size + 1);
    }
  }

  const rowClass = (section: GuideSection) =>
    cn(
      "scroll-mt-24 text-start outline-none transition-shadow duration-500",
      highlighted === section.id &&
        "relative z-10 rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background",
    );

  const renderSection = (section: GuideSection) => {
    const key = `articles.${slug}.sections.${section.id}`;
    // Optional extras: real-life examples and a worked number.
    const examples = t(`${key}.examples`, { defaultValue: "" });
    const calc = t(`${key}.calc`, { defaultValue: "" });
    const step = stepNumbers.get(section.id);
    const content = (
      <>
        <h2
          id={`guide-${slug}-${section.id}`}
          className="text-base font-semibold leading-tight"
        >
          {t(`${key}.title`)}
        </h2>
        <div className="mt-1.5 space-y-1.5 text-sm">
          <GuideRichText
            text={t(`${key}.body`)}
            className={section.tone ? undefined : "text-foreground/90"}
          />
          {examples && (
            <p className="leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {t("article.examples")}{" "}
              </span>
              {examples}
            </p>
          )}
          {calc && (
            <p className="tabular-nums text-muted-foreground">
              {withLtrAmounts(calc)}
            </p>
          )}
        </div>
      </>
    );
    if (!step) return content;
    return (
      <div className="flex gap-3">
        <span
          aria-hidden="true"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold tabular-nums text-primary-foreground"
        >
          {step}
        </span>
        <div className="min-w-0 flex-1 pt-0.5">{content}</div>
      </div>
    );
  };

  return (
    <div ref={containerRef} className="space-y-4" dir={i18n.dir()}>
      <FormattedText
        as="p"
        className="text-base leading-relaxed text-muted-foreground"
      >
        {t(`articles.${slug}.intro`)}
      </FormattedText>

      {slug === "ai-chat" && <AssistantActionsOverview />}

      {slug === "transaction-types" ? (
        <TransactionTypesGuide
          // A new ?s= target (the help sheet reopened elsewhere) starts from that type.
          key={focusSection}
          focusSection={focusSection}
          highlighted={highlighted}
        />
      ) : (
        <>
          {slug === "maaser-vs-chomesh" && <MaaserChomeshGuide />}
          {groups.map((group) =>
            group[0].tone ? (
              <section
                key={group[0].id}
                data-guide-section={group[0].id}
                tabIndex={-1}
                aria-labelledby={`guide-${slug}-${group[0].id}`}
                className={cn(
                  rowClass(group[0]),
                  "rounded-lg border p-4",
                  toneClass[group[0].tone],
                )}
              >
                {renderSection(group[0])}
              </section>
            ) : (
              <div
                key={group[0].id}
                className="divide-y rounded-lg border bg-card"
              >
                {group.map((section) => (
                  <section
                    key={section.id}
                    data-guide-section={section.id}
                    tabIndex={-1}
                    aria-labelledby={`guide-${slug}-${section.id}`}
                    className={cn(rowClass(section), "p-4")}
                  >
                    {renderSection(section)}
                  </section>
                ))}
              </div>
            ),
          )}
        </>
      )}
    </div>
  );
}
