// Version 3 of the sidebar
import { lazy, Suspense, useState, useLayoutEffect, useRef, useEffect, useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Home,
  PlusCircle,
  Settings,
  Info,
  User,
  Book,
  Table,
  PieChart,
  MessageCircleQuestionMark,
} from "lucide-react";
import { ContactDialog } from "@/components/layout/ContactDialog";
import { onAssistantOpenRequest } from "@/components/ai-intake/assistant-open";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Link, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SupportPayLink } from "@/components/support/SupportPayLink";
import { SUPPORT_PAYMENT_URL } from "@/lib/support-payment";
import { PlatformIndicator } from "./PlatformIndicator";
import { usePlatform } from "@/contexts/PlatformContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { Skeleton } from "@/components/ui/skeleton";
import { logger } from "@/lib/logger";
import { HomeFeedbackCard } from "@/components/feedback/HomeFeedbackCard";
import type { AssistantDrawerHandle } from "@/components/ai-intake/AssistantDrawer";
import { useAiIntakeUi } from "@/lib/ai/flags";
import { takeSharedIntake, type SharedIntake } from "@/lib/ai/share-target";
import { BrandSidebarLogo } from "@/components/brand/BrandSidebarLogo";
import { SIDEBAR_SIZE } from "./sidebarSize";

interface SidebarProps {
  expanded?: boolean;
  inSheet?: boolean;
  onLinkClick?: () => void;
}

type SliderStyle = { opacity: number; top: number; height: number };

// The AI drawer and its inspiration library load only for users who see it.
const AssistantDrawer = lazy(() =>
  import("@/components/ai-intake/AssistantDrawer").then((module) => ({ default: module.AssistantDrawer }))
);

function deliverShare(handle: AssistantDrawerHandle, shared: SharedIntake) {
  if (shared.kind === "file") handle.receive(shared.file);
  else handle.receiveText(shared.text);
}

export function Sidebar({
  expanded = false,
  inSheet = false,
  onLinkClick,
}: SidebarProps) {
  const currentPath = useRouterState({ select: (s) => s.location.pathname });
  const { platform } = usePlatform();
  const { session, loading: authLoading } = useAuth();
  const { t, i18n } = useTranslation("navigation");

  const [profileFullName, setProfileFullName] = useState<string | null>(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const assistantRef = useRef<AssistantDrawerHandle | null>(null);
  const pendingShare = useRef<SharedIntake | null>(null);
  const showAssistant = useAiIntakeUi(platform, Boolean(session?.user));

  // The floating button opens the drawer of the persistent sidebar, which is mounted on every screen size.
  useEffect(() => {
    if (inSheet || !showAssistant) return;
    return onAssistantOpenRequest(() => setAssistantOpen(true));
  }, [inSheet, showAssistant]);

  // The drawer loads lazily, so a share can arrive before it mounts. It waits here.
  const receiveRef = useCallback((handle: AssistantDrawerHandle | null) => {
    assistantRef.current = handle;
    const shared = pendingShare.current;
    if (!handle || !shared) return;
    pendingShare.current = null;
    deliverShare(handle, shared);
  }, []);

  useEffect(() => {
    // A share waits (it expires after a day) until the flag answers yes; no flag, no IndexedDB.
    if (inSheet || authLoading || platform === "loading" || !showAssistant) return;
    let cancelled = false;
    void takeSharedIntake().then((shared) => {
      if (cancelled || !shared) return;
      setAssistantOpen(true);
      if (assistantRef.current) deliverShare(assistantRef.current, shared);
      else pendingShare.current = shared;
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [inSheet, authLoading, platform, showAssistant]);

  // Parent wrapper (non-scroll) that contains: scrollable nav + bottom profile card
  const listRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [sliderStyle, setSliderStyle] = useState<SliderStyle>({
    opacity: 0,
    top: 0,
    height: 0,
  });

  const expandedWidth = SIDEBAR_SIZE.expandedWidth.className;
  const collapsedWidth = SIDEBAR_SIZE.collapsedWidth.className;

  // --- Slider measurement (active item background) ---
  useLayoutEffect(() => {
    const listEl = listRef.current;
    const scrollEl = scrollRef.current;
    if (!listEl) return;

    let raf = 0;

    const measure = () => {
      if (!listEl) return;
      const activeEl = listEl.querySelector(
        '[data-active="true"]'
      ) as HTMLElement | null;

      if (!activeEl) {
        setSliderStyle((prev) =>
          prev.opacity === 0 ? prev : { ...prev, opacity: 0 }
        );
        return;
      }

      const listRect = listEl.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      const top = elRect.top - listRect.top; // works for both scrolled nav and bottom card
      const height = elRect.height;

      setSliderStyle((prev) => {
        const next = { opacity: 1, top, height };
        return prev.opacity === next.opacity &&
          prev.top === next.top &&
          prev.height === next.height
          ? prev
          : next;
      });
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };

    schedule();
    window.addEventListener("resize", schedule);
    // listen to the inner scroller only (since parent doesn't scroll)
    scrollEl?.addEventListener("scroll", schedule, { passive: true });

    // observe size/content changes
    const roList =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(schedule)
        : null;
    const roScroll =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(schedule)
        : null;

    roList?.observe(listEl);
    scrollEl && roScroll?.observe(scrollEl);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", schedule);
      scrollEl?.removeEventListener("scroll", schedule);
      roList?.disconnect();
      roScroll?.disconnect();
    };
  }, [currentPath, expanded, i18n.language]);

  // --- Profile fetch ---
  useEffect(() => {
    if (platform === "web" && session?.user && !authLoading) {
      let isMounted = true;
      setProfileLoading(true);
      setProfileFullName(null);
      setProfileAvatarUrl(null);

      (async () => {
        try {
          const { data, error } = await supabase
            .from("profiles")
            .select(`full_name, avatar_url`)
            .eq("id", session.user.id)
            .single();

          if (error && (error as any).code !== "PGRST116") throw error;

          if (isMounted && data) {
            setProfileFullName(data.full_name);
            setProfileAvatarUrl(data.avatar_url);
          }
        } catch (err) {
          if (import.meta.env.DEV) {
            logger.error("[Sidebar] profile fetch error:", err);
          }
        } finally {
          if (isMounted) setProfileLoading(false);
        }
      })();

      return () => {
        isMounted = false;
      };
    } else {
      setProfileLoading(false);
      setProfileFullName(null);
      setProfileAvatarUrl(null);
    }
  }, [platform, session, authLoading]);

  const NavLink = ({
    to,
    href,
    icon: Icon,
    children,
    tooltip,
    className, // קבלת className
    ...props
  }: {
    to?: string;
    href?: string;
    icon: React.ElementType;
    children: React.ReactNode;
    tooltip?: ReactNode;
    className?: string;
    [key: string]: any;
  }) => {
    const isActive =
      to && (to === "/" ? currentPath === to : currentPath.startsWith(to));
    const isRtl = i18n.dir() === "rtl";

    const content = (
      <>
        <Icon className="h-6 w-6 min-w-[24px] flex-shrink-0" />
        <span
          className={cn(
            "whitespace-nowrap overflow-hidden transition-all duration-300 ease-in-out min-w-0",
            expanded
              ? "max-w-[200px] opacity-100 flex-1"
              : "max-w-0 opacity-0 flex-none",
            expanded ? "ms-4" : "mx-0"
          )}
        >
          {children}
        </span>
      </>
    );

    const button = (
      <Button
        variant="ghost"
        className={cn(
          "w-full z-10 overflow-hidden max-w-full",
          "transition-all duration-300",
          "justify-start",
          // Expanded desktop rail and the mobile drawer: drop Button gap-2 and trim
          // px-4 to px-3 so labels keep spare width. The collapsed rail stays px-4.
          expanded ? "gap-0 px-3" : "px-4",
          inSheet ? "min-h-11" : "h-12",
          isActive
            ? "text-secondary-foreground hover:bg-transparent"
            : "text-foreground",
          "[&_svg]:size-6",
          className // הוספת className בסוף כדי לאפשר דריסה
        )}
        asChild
        onClick={href ? undefined : onLinkClick}
      >
        {href ? (
          <SupportPayLink
            className="flex items-center w-full min-w-0 max-w-full overflow-hidden"
            onNavigate={onLinkClick}
            {...props}
          >
            {content}
          </SupportPayLink>
        ) : (
          <Link
            to={to!}
            data-active={isActive}
            className="flex items-center w-full min-w-0 max-w-full overflow-hidden"
            {...props}
          >
            {content}
          </Link>
        )}
      </Button>
    );

    if (tooltip) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent
            // Beside a 176px sheet the side tooltip is wider than the free
            // space, and collision padding will not slide it back onto the screen.
            // Under the row, at the row's own width, the whole note stays visible.
            side={inSheet ? "bottom" : isRtl ? "left" : "right"}
            sideOffset={8}
            className={
              inSheet
                ? "w-[var(--radix-tooltip-trigger-width)] max-w-[min(var(--radix-tooltip-trigger-width),calc(100vw-2rem))]"
                : "max-w-xs"
            }
          >
            <div className="whitespace-normal break-words text-start text-sm" dir={i18n.dir()}>
              {tooltip}
            </div>
          </TooltipContent>
        </Tooltip>
      );
    }

    return button;
  };

  return (
    <div
      className={cn(
        "flex flex-col transition-all duration-300 overflow-hidden",
        inSheet ? "h-full" : "h-screen overflow-hidden py-4",
        expanded ? expandedWidth : collapsedWidth
      )}
      dir={i18n.dir()}
    >
      <Link
        to="/"
        onClick={onLinkClick}
        aria-label={t("appName")}
        className="block w-full mb-6 shrink-0"
      >
        <span className="sr-only">{t("appName")}</span>
        {/* Morphs between the wide logo (expanded) and the square logo (collapsed). */}
        <BrandSidebarLogo expanded={expanded} dir={i18n.dir()} />
      </Link>

      {/* Parent wrapper (non-scroll) */}
      <div
        ref={listRef}
        className={cn(
          "relative flex-1 p-1 overflow-x-hidden",
          "flex flex-col min-h-0 gap-1",
          inSheet ? "overflow-y-auto" : ""
        )}
      >
        {/* Slider overlay over the whole wrapper */}
        <div
          className="absolute z-0 bg-secondary rounded-md transition-[transform,height,opacity] duration-200 ease-in-out pointer-events-none"
          style={{
            opacity: sliderStyle.opacity,
            height: `${sliderStyle.height}px`,
            transform: `translateY(${Math.max(0, sliderStyle.top)}px)`,
            left: "0.25rem",
            right: "0.25rem",
            top: 0,
            willChange: "transform,height",
          }}
        >
          <div
            className={cn(
              "absolute inset-y-2 w-1 bg-primary",
              i18n.dir() === "rtl"
                ? "right-0 rounded-l-full"
                : "left-0 rounded-r-full"
            )}
          />
        </div>

        {/* Scrollable NAV area */}
        <div
          ref={scrollRef}
          className={cn(
            "overflow-x-hidden min-w-0",
            inSheet ? "flex-none" : "flex-1 min-h-0 overflow-y-auto"
          )}
        >
          <nav className="flex flex-col gap-1 min-w-0">
            <NavLink to="/" icon={Home}>
              {t("menu.home")}
            </NavLink>
            <NavLink
              to="/add-transaction"
              icon={PlusCircle}
              data-onboarding="nav-add-transaction"
            >
              {t("menu.addTransaction")}
            </NavLink>
            <NavLink to="/transactions-table" icon={Table}>
              {t("menu.transactionsTable")}
            </NavLink>
            <NavLink to="/analytics" icon={PieChart}>
              {t("menu.analytics")}
            </NavLink>
            <NavLink
              to="/halacha"
              icon={(props) => (
                <Book {...props} style={{ transform: "scaleX(-1)" }} />
              )}
            >
              {t("menu.halacha")}
            </NavLink>
            <NavLink to="/settings" icon={Settings}>
              {t("menu.settings")}
            </NavLink>
            <NavLink to="/about" icon={Info}>
              {t("menu.about")}
            </NavLink>
            {/* "Contact" lives in the menu on every platform; the floating button is only the assistant's. */}
            {platform !== "loading" ? (
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  "w-full h-12 justify-start text-foreground [&_svg]:size-6",
                  expanded ? "gap-0 px-3" : "px-4"
                )}
                onClick={() => setContactOpen(true)}
              >
                <MessageCircleQuestionMark className="min-w-[24px] flex-shrink-0" />
                <span className={expanded ? "ms-4" : "sr-only"}>
                  {t("menu.contact")}
                </span>
              </Button>
            ) : null}

            {/* Support Us Button - Standard Style */}
            <NavLink
              href={SUPPORT_PAYMENT_URL}
              icon={({ className, ...props }: { className?: string }) => (
                <img
                  src="/donate.svg"
                  alt=""
                  className={cn(
                    className,
                    "h-7 w-7 min-w-[28px]",
                    "dark:invert"
                  )}
                  {...props}
                />
              )}
              target="_blank"
              rel="noopener noreferrer"
              tooltip={t("menu.donateTooltip")}
              className="hover:bg-golden-hover hover:text-yellow-900 dark:hover:bg-yellow-600 dark:hover:text-yellow-950"
            >
              {t("menu.supportUs")}
            </NavLink>
          </nav>
        </div>

        {/* Divider spans the padded width */}
        <div className={cn("my-2 h-px bg-border/20", inSheet ? "shrink-0" : "")} />

        {/* Feedback (above profile) — web + PostHog only; hides after submit */}
        {platform === "web" && session?.user && (
          <div className={inSheet ? "shrink-0" : ""}>
            <HomeFeedbackCard variant="sidebar" expanded={expanded} />
          </div>
        )}

        {/* Bottom-pinned Profile card (NOT inside the scroller) */}
        {platform === "web" && session?.user && (
          <Link
            to="/profile"
            onClick={onLinkClick}
            data-active={currentPath.startsWith("/profile")}
            aria-label={t("menu.profile")}
            className={cn(
              "flex items-center rounded-md transition-all duration-300 relative z-10 min-w-0 overflow-hidden",
              "hover:bg-muted/50 justify-start px-3 h-14",
              inSheet ? "shrink-0" : ""
            )}
          >
            {authLoading || profileLoading ? (
              <>
                <Skeleton className="rounded-full flex-shrink-0 h-8 w-8" />
                <div
                  className={cn(
                    "flex flex-col gap-1 min-w-0 overflow-hidden transition-all duration-300 ease-in-out",
                    expanded
                      ? "opacity-100 max-w-[200px] flex-1"
                      : "opacity-0 max-w-0 flex-none",
                    expanded ? (i18n.dir() === "rtl" ? "mr-4" : "ml-4") : "mx-0"
                  )}
                >
                  <Skeleton className="h-4 w-3/4" />
                </div>
              </>
            ) : profileAvatarUrl ? (
              <>
                <img
                  src={profileAvatarUrl}
                  alt={profileFullName || "User Avatar"}
                  loading="lazy"
                  decoding="async"
                  className="rounded-full object-cover flex-shrink-0 h-8 w-8"
                />
                {!authLoading && !profileLoading && (
                  <div
                    className={cn(
                      "flex flex-col text-sm transition-all duration-300 ease-in-out text-foreground min-w-0 overflow-hidden",
                      expanded
                        ? "opacity-100 max-w-[200px] flex-1"
                        : "opacity-0 max-w-0 flex-none",
                      expanded
                        ? i18n.dir() === "rtl"
                          ? "mr-4"
                          : "ml-4"
                        : "mx-0"
                    )}
                  >
                    {profileFullName && (
                      <span className="font-semibold truncate">
                        {profileFullName}
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="rounded-full bg-muted flex items-center justify-center text-muted-foreground flex-shrink-0 h-8 w-8">
                  <User className="h-5 w-5" />
                </div>
                {!authLoading && !profileLoading && (
                  <div
                    className={cn(
                      "flex flex-col text-sm transition-all duration-300 ease-in-out text-foreground min-w-0 overflow-hidden",
                      expanded
                        ? "opacity-100 max-w-[200px] flex-1"
                        : "opacity-0 max-w-0 flex-none",
                      expanded
                        ? i18n.dir() === "rtl"
                          ? "mr-4"
                          : "ml-4"
                        : "mx-0"
                    )}
                  >
                    {profileFullName && (
                      <span className="font-semibold truncate">
                        {profileFullName}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </Link>
        )}
      </div>

      {/* Bottom area (separate): platform indicator & border */}
      <div className={cn("mt-auto pt-4 border-t border-border/20 px-1", inSheet ? "shrink-0" : "")}>
        <PlatformIndicator expanded={expanded} />
      </div>
      {/* Only the persistent sidebar holds the drawer; the floating button opens it on every screen size. */}
      {showAssistant && !inSheet ? (
        <Suspense fallback={null}>
          <AssistantDrawer
            open={assistantOpen}
            onOpenChange={setAssistantOpen}
            receiveRef={receiveRef}
            userName={profileFullName}
            onNavigate={() => {
              setAssistantOpen(false);
              onLinkClick?.();
            }}
          />
        </Suspense>
      ) : null}
      <ContactDialog open={contactOpen} onOpenChange={setContactOpen} />
    </div>
  );
}
