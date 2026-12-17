import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GuideArticle } from "@/components/guides/GuideArticle";
import { useOnboardingUi } from "@/components/onboarding/OnboardingContext";
import { usePlatform } from "@/contexts/PlatformContext";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import {
  getGuide,
  isGuideSlug,
  visibleSections,
  type GuideLink,
  type GuideSlug,
} from "@/lib/guides/registry";
import { scrollToPageTop } from "@/lib/utils/scroll";

export function GuideArticlePage() {
  const { slug } = useParams({ from: "/about/guides/$slug" });
  const { s: section } = useSearch({ from: "/about/guides/$slug" });
  const { platform } = usePlatform();

  if (!isGuideSlug(slug)) {
    return <Navigate to="/about/guides" replace />;
  }
  // A hidden guide is unlisted; its URL goes back to the list, like an unknown slug.
  if (getGuide(slug).hidden) {
    return <Navigate to="/about/guides" replace />;
  }
  // The assistant has no desktop version, so neither does its guide.
  if (getGuide(slug).requiresAiAssistant && platform === "desktop") {
    return <Navigate to="/about/guides" replace />;
  }
  // Only a section this reader can see: a bogus or other-platform ?s= is a plain open.
  const validSection = visibleSections(getGuide(slug), platform).some(
    (s) => s.id === section,
  )
    ? section
    : undefined;
  return <GuideArticleView key={slug} slug={slug} section={validSection} />;
}

function GuideArticleView({
  slug,
  section,
}: {
  slug: GuideSlug;
  section?: string;
}) {
  const { t, i18n } = useTranslation("guides");
  const navigate = useNavigate();
  const { restartTour } = useOnboardingUi();
  const rootRef = useRef<HTMLDivElement>(null);
  const BackIcon = i18n.dir() === "rtl" ? ArrowRight : ArrowLeft;
  const guide = getGuide(slug);

  useEffect(() => {
    // The app scrolls inside its main container, which keeps the previous page's offset.
    if (!section) scrollToPageTop(rootRef.current);
    trackProductEvent("guide_viewed", {
      guide_slug: slug,
      section_id: section ?? null,
      source: "page",
    });
    // One view per article open; a later ?s= change on the same page is not a new view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const onLinkClick = (link: GuideLink) => {
    trackProductEvent("guide_cta_clicked", { guide_slug: slug, cta: link.id });
    if (link.id === "start_tour") {
      restartTour();
      void navigate({ to: "/" });
    }
  };

  return (
    <div
      ref={rootRef}
      className="mx-auto grid max-w-3xl gap-6"
      dir={i18n.dir()}
    >
      <div className="grid gap-3 text-start">
        <Link
          to="/about/guides"
          className="inline-flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BackIcon className="h-4 w-4" aria-hidden="true" />
          {t("article.back")}
        </Link>
        <div className="flex items-center gap-3">
          <guide.icon
            className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-300"
            aria-hidden="true"
          />
          <h1 className="text-2xl font-bold text-foreground">
            {t(`articles.${slug}.title`)}
          </h1>
        </div>
      </div>

      <GuideArticle slug={slug} focusSection={section} />

      {guide.links.length > 0 && (
        <nav
          aria-label={t("article.linksTitle")}
          className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:flex-wrap"
        >
          {guide.links.map((link, index) => {
            const label = t(`links.${link.id}`);
            const variant = index === 0 ? "default" : "outline";
            if (link.id === "start_tour") {
              return (
                <Button
                  key={link.id}
                  type="button"
                  variant={variant}
                  className="h-11 w-full sm:w-auto"
                  onClick={() => onLinkClick(link)}
                >
                  {label}
                </Button>
              );
            }
            return (
              <Button
                key={link.id}
                asChild
                variant={variant}
                className="h-11 w-full sm:w-auto"
              >
                <Link
                  to={link.to}
                  search={link.id === "halacha" ? { tab: link.tab } : undefined}
                  onClick={() => onLinkClick(link)}
                >
                  {label}
                </Link>
              </Button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
