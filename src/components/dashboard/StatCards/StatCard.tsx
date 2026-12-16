import React, { useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { LucideIcon, BadgePlus } from "lucide-react";
import { formatCurrency } from "@/lib/utils/currency";
import CountUp from "react-countup";
import { useAnimatedCounter } from "@/hooks/useAnimatedCounter";
import { MagicStatCard } from "./MagicStatCard";
import { useFitText } from "./useFitText";
import { useDonationStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// Define a type for the color schemes for better type safety
type ColorScheme = "green" | "red" | "blue" | "purple" | "orange" | "yellow";

interface StatCardProps {
  title: string;
  value: number | null;
  isLoading: boolean;
  error: string | null;
  icon: LucideIcon;
  titleIcon?: LucideIcon;
  colorScheme: ColorScheme;
  footerContent?: React.ReactNode;
  subtitleContent?: React.ReactNode;
  isSpecial?: boolean; // Add special prop for enhanced styling
  onAddClick?: () => void; // New prop for add button functionality
  showAddButton?: boolean; // New prop to control add button visibility
  addButtonTooltip?: string; // New prop for tooltip text
  addButtonOnboarding?: string;
}

const colorStyles: Record<
  ColorScheme,
  {
    bg: string;
    shadow: string;
    icon: string;
    text: string;
    gradient: string;
  }
> = {
  green: {
    bg: "bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900",
    shadow: "hover:shadow-green-200/50 dark:hover:shadow-green-900/50",
    icon: "text-green-600 dark:text-green-400",
    text: "bg-gradient-to-r from-green-600 to-teal-600 bg-clip-text text-transparent dark:from-green-400 dark:to-teal-400",
    gradient: "rgba(34, 197, 94, 0.3)",
  },
  red: {
    bg: "bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950 dark:to-red-900",
    shadow: "hover:shadow-red-200/50 dark:hover:shadow-red-900/50",
    icon: "text-red-600 dark:text-red-400",
    text: "bg-gradient-to-r from-red-600 to-rose-600 bg-clip-text text-transparent dark:from-red-400 dark:to-rose-400",
    gradient: "rgba(239, 68, 68, 0.3)",
  },
  blue: {
    bg: "bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900",
    shadow: "hover:shadow-blue-200/50 dark:hover:shadow-blue-900/50",
    icon: "text-blue-600 dark:text-blue-400",
    text: "bg-gradient-to-r from-blue-600 to-sky-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-sky-400",
    gradient: "rgba(59, 130, 246, 0.3)",
  },
  purple: {
    bg: "bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900",
    shadow: "hover:shadow-purple-200/50 dark:hover:shadow-purple-900/50",
    icon: "text-purple-600 dark:text-purple-400",
    text: "bg-gradient-to-r from-purple-600 to-violet-600 bg-clip-text text-transparent dark:from-purple-400 dark:to-violet-400",
    gradient: "rgba(147, 51, 234, 0.3)",
  },
  orange: {
    bg: "bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900",
    shadow: "hover:shadow-orange-200/50 dark:hover:shadow-orange-900/50",
    icon: "text-orange-600 dark:text-orange-400",
    text: "bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent dark:from-orange-400 dark:to-amber-400",
    gradient: "rgba(249, 115, 22, 0.3)",
  },
  yellow: {
    bg: "bg-gradient-to-br from-yellow-50 to-yellow-100 dark:from-yellow-950 dark:to-yellow-900",
    shadow: "hover:shadow-yellow-200/50 dark:hover:shadow-yellow-900/50",
    icon: "text-yellow-600 dark:text-yellow-400",
    text: "bg-gradient-to-r from-yellow-500 to-amber-500 bg-clip-text text-transparent dark:from-yellow-400 dark:to-amber-400",
    gradient: "rgba(234, 179, 8, 0.3)",
  },
};

export function StatCard({
  title,
  value,
  isLoading,
  error,
  icon: Icon,
  titleIcon: TitleIcon,
  colorScheme,
  footerContent,
  subtitleContent,
  isSpecial = false, // Default to false
  onAddClick,
  showAddButton = false, // Default to false
  addButtonTooltip = "", // Default to empty string
  addButtonOnboarding,
}: StatCardProps) {
  const { t, i18n } = useTranslation("dashboard");
  const defaultCurrency = useDonationStore(
    (state) => state.settings.defaultCurrency,
  );

  const { displayValue, isReady, startAnimateValue } = useAnimatedCounter({
    serverValue: value,
    isLoading,
  });

  const styles = colorStyles[colorScheme];
  const amountContainerRef = useRef<HTMLDivElement>(null);
  const amountRef = useRef<HTMLSpanElement>(null);
  useFitText(
    amountContainerRef,
    amountRef,
    formatCurrency(displayValue, defaultCurrency, i18n.language),
    isReady && !error,
  );

  // Special styling for the overall required card
  const specialStyles = isSpecial
    ? {
        border: "border-2 border-blue-500 dark:border-blue-800",
        shadow:
          "shadow-lg hover:shadow-xl shadow-blue-500/20 dark:shadow-blue-900/30",
        bg: "bg-gradient-to-br from-blue-50 via-blue-100 to-blue-200 dark:from-blue-950 dark:via-blue-950 dark:to-blue-900",
        ring: "ring-2 ring-blue-200 dark:ring-blue-900",
      }
    : {};

  return (
    <MagicStatCard
      className={`${isSpecial ? specialStyles.bg : styles.bg} ${
        isSpecial ? specialStyles.shadow : styles.shadow
      } ${isSpecial ? specialStyles.border : ""} ${
        isSpecial ? specialStyles.ring : ""
        // controls the card height
      } transition-all duration-300 min-h-[112px] md:min-h-[185px] mobile-landscape:!min-h-[96px]`}
      gradientColor={styles.gradient}
    >
      <div className="relative h-full flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between pb-2 max-md:pb-1 px-3 sm:px-6 max-md:px-2 max-md:pt-2 mobile-landscape:pt-2 mobile-landscape:gap-1">
          <CardTitle className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium leading-tight max-md:leading-none max-md:min-w-0 max-md:flex-1 mobile-landscape:min-w-0 mobile-landscape:flex-1 mobile-landscape:text-[11px]">
            {TitleIcon && <TitleIcon className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${styles.icon} max-md:shrink-0 mobile-landscape:shrink-0`} />}
            {title}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Icon className={`h-4 w-4 sm:h-5 sm:w-5 ${styles.icon} flex-shrink-0`} />
            {showAddButton && onAddClick && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onAddClick}
                    data-onboarding={addButtonOnboarding}
                    className={`md:hidden mobile-landscape:!inline-flex size-11 mobile-landscape:!size-9 p-0 hover:bg-white/20 dark:hover:bg-black/20 transition-all duration-200 hover:scale-105 shadow-md hover:shadow-lg ${styles.icon}`}
                  >
                    <BadgePlus className="h-6 w-6 mobile-landscape:!h-5 mobile-landscape:!w-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  <p className="max-w-xs text-sm" dir={i18n.dir()}>
                    {addButtonTooltip}
                  </p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col flex-1 !pb-1 px-3 sm:px-6 max-md:px-2 max-md:pt-0">
          <div
            className={`text-center ${
              i18n.dir() === "rtl" ? "sm:text-right" : "sm:text-left"
            } relative mt-2 sm:mt-0 max-md:mt-0 h-10 sm:h-12 max-md:h-8`}
            ref={amountContainerRef}
          >
            {error ? (
              <p className="text-xs text-red-500" dir={i18n.dir()}>
                {t("monthlyChart.error")}
              </p>
            ) : !isReady ? (
              <span
                aria-hidden
                className="inline-block h-8 w-24 animate-pulse rounded-md bg-foreground/10"
              />
            ) : (
              <span
                ref={amountRef}
                className={`ph-mask inline-block text-2xl sm:text-3xl max-md:!text-[clamp(20px,6vw,26px)] mobile-landscape:!text-[clamp(16px,3.4vw,22px)] font-bold tabular-nums whitespace-nowrap ${styles.text}`}
                data-ph-mask
              >
                <CountUp
                  start={startAnimateValue}
                  end={displayValue}
                  duration={0.75}
                  decimals={2}
                  formattingFn={(val) =>
                    formatCurrency(val, defaultCurrency, i18n.language)
                  }
                />
              </span>
            )}
          </div>
          <div
            className={`mt-auto text-xs text-muted-foreground mobile-landscape:hidden ${
              i18n.dir() === "rtl" ? "text-right" : "text-left"
            }`}
            dir={i18n.dir()}
          >
            {subtitleContent}
          </div>
        </CardContent>
        {footerContent && (
          <CardFooter className="pt-2">{footerContent}</CardFooter>
        )}

        {showAddButton && onAddClick && (
          <div
            className={`absolute bottom-2 max-md:hidden mobile-landscape:hidden ${
              i18n.dir() === "rtl" ? "left-2" : "right-2"
            }`}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onAddClick}
                  data-onboarding={addButtonOnboarding}
                  className={`h-8 w-8 sm:h-10 sm:w-10 p-0 hover:bg-white/20 dark:hover:bg-black/20 transition-all duration-200 hover:scale-105 shadow-md hover:shadow-lg ${styles.icon}`}
                >
                  <BadgePlus className="h-5 w-5 sm:h-6 sm:w-6 [&]:!size-5 sm:[&]:!size-6" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="max-w-xs text-sm" dir={i18n.dir()}>
                  {addButtonTooltip}
                </p>
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </MagicStatCard>
  );
}
