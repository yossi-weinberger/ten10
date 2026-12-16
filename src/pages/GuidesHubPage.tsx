import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { usePlatform } from "@/contexts/PlatformContext";
import { useAuth } from "@/contexts/AuthContext";
import { useAiIntakeUi } from "@/lib/ai/flags";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import { PromoVideoButton } from "@/components/guides/PromoVideoButton";
import { PUBLISHED_GUIDES } from "@/lib/guides/registry";
import { scrollToPageTop } from "@/lib/utils/scroll";
import { staggerContainer, staggerItem } from "@/hooks/useScrollAnimation";

/** /about/guides: the list of guides, opened from the About tile. */
export function GuidesHubPage() {
  const { t, i18n } = useTranslation("guides");
  const { platform } = usePlatform();
  const { user } = useAuth();
  const showAssistantGuide = useAiIntakeUi(platform, Boolean(user));
  const shouldReduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const isRtl = i18n.dir() === "rtl";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const ReadIcon = isRtl ? ArrowLeft : ArrowRight;

  const guides = PUBLISHED_GUIDES.filter(
    (guide) => !guide.requiresAiAssistant || showAssistantGuide,
  );

  useEffect(() => {
    // The app's main container keeps the previous page's offset (e.g. a long form).
    scrollToPageTop(rootRef.current);
    trackProductEvent("guides_hub_viewed");
  }, []);

  return (
    <div
      ref={rootRef}
      className="mx-auto grid max-w-5xl gap-6"
      dir={i18n.dir()}
    >
      <div className="grid gap-3 text-start">
        <Link
          to="/about"
          className="inline-flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BackIcon className="h-4 w-4" aria-hidden="true" />
          {t("hub.back")}
        </Link>
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold text-foreground">
            {t("hub.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("hub.subtitle")}</p>
        </div>
        {platform === "web" && (
          <PromoVideoButton
            label={t("hub.video")}
            size="sm"
            className="w-fit"
            onPlay={() =>
              trackProductEvent("guide_video_played", { video_id: "promo" })
            }
          />
        )}
      </div>

      <motion.ul
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        initial={shouldReduceMotion ? false : "hidden"}
        animate="visible"
        variants={staggerContainer}
      >
        {guides.map(({ slug, icon: Icon }) => (
          <motion.li key={slug} variants={staggerItem} className="h-full">
            <Link
              to="/about/guides/$slug"
              params={{ slug }}
              className="group flex h-full flex-col gap-3 rounded-xl border border-emerald-900/10 bg-card p-5 text-start shadow-sm transition-shadow hover:border-emerald-900/20 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-emerald-100/10 dark:hover:border-emerald-100/20"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Icon
                  className="h-5 w-5"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </span>
              <h2 className="font-semibold leading-tight text-foreground">
                {t(`articles.${slug}.title`)}
              </h2>
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">
                {t(`articles.${slug}.summary`)}
              </p>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
                {t("hub.read")}
                <ReadIcon className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}
