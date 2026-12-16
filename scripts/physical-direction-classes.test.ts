import { describe, expect, it } from "vitest";
import {
  compareWithLegacy,
  countPhysicalDirectionClasses,
  findPhysicalDirectionClasses,
} from "./physical-direction-classes";

/**
 * Files that had physical-direction classes when this ratchet landed
 * (2026-12-15). Counts may only go down; new files start at zero.
 * Do not raise a count: use the logical class instead.
 */
const LEGACY_PHYSICAL_DIRECTION_COUNTS: Record<string, number> = {
  "src/components/MobileSortPicker.tsx": 4,
  "src/components/TransactionsTable/BulkEditDialog.tsx": 4,
  "src/components/TransactionsTable/ExportButton.tsx": 1,
  "src/components/TransactionsTable/RecurringTransactionEditModal.tsx": 4,
  "src/components/TransactionsTable/RecurringTransactionsFilters.tsx": 9,
  "src/components/TransactionsTable/TransactionEditModal.tsx": 4,
  "src/components/TransactionsTable/TransactionsFilters.tsx": 12,
  "src/components/TransactionsTable/TransactionsTableDisplay.tsx": 3,
  "src/components/UserInfoDisplay.tsx": 1,
  "src/components/admin/monitoring/stats/CloudflareStatsDisplay.tsx": 2,
  "src/components/admin/monitoring/stats/DatabaseStats.tsx": 1,
  "src/components/admin/monitoring/stats/VercelStatsDisplay.tsx": 2,
  "src/components/ai-intake/BetaTermsDialog.tsx": 2,
  "src/components/analytics/RecurringForecastInsight.tsx": 1,
  "src/components/dashboard/StatCards/StatCard.tsx": 6,
  "src/components/dashboard/StatsCards.tsx": 3,
  "src/components/feedback/HomeFeedbackCard.tsx": 2,
  "src/components/forms/transaction-form-parts/CurrencyConversionSection.tsx": 5,
  "src/components/forms/transaction-form-parts/FlagToggleButton.tsx": 1,
  "src/components/forms/transaction-form-parts/TransactionTypeSelector.tsx": 1,
  "src/components/halacha/HalachaPageWithVerticalTabs.tsx": 7,
  "src/components/halacha/tabs/FaqTab.tsx": 1,
  "src/components/import/ImportRowEditModal.tsx": 4,
  "src/components/import/ImportWizard.tsx": 2,
  "src/components/layout/AuthLayout.tsx": 2,
  "src/components/layout/ContactDialog.tsx": 3,
  "src/components/layout/PlatformIndicator.tsx": 4,
  "src/components/layout/Sidebar.tsx": 12,
  "src/components/settings/FinancialSettingsCard.tsx": 1,
  "src/components/settings/NotificationSettingsCard.tsx": 3,
  "src/components/settings/VersionInfoCard.tsx": 2,
  "src/components/ui/CurrencyPicker.tsx": 1,
  "src/components/ui/ResponsiveConfirmationDialog.tsx": 4,
  "src/components/ui/alert-dialog.tsx": 2,
  "src/components/ui/alert.tsx": 2,
  "src/components/ui/animated-text.tsx": 2,
  "src/components/ui/calendar.tsx": 6,
  "src/components/ui/carousel.tsx": 6,
  "src/components/ui/category-combobox.tsx": 15,
  "src/components/ui/command.tsx": 2,
  "src/components/ui/data-table.tsx": 3,
  "src/components/ui/date-picker.tsx": 23,
  "src/components/ui/date-range-picker.tsx": 18,
  "src/components/ui/dialog.tsx": 1,
  "src/components/ui/drawer.tsx": 1,
  "src/components/ui/dropdown-menu.tsx": 11,
  "src/components/ui/input-otp.tsx": 4,
  "src/components/ui/language-toggle.tsx": 1,
  "src/components/ui/live-waveform.tsx": 1,
  "src/components/ui/pagination.tsx": 2,
  "src/components/ui/payment-method-combobox.tsx": 15,
  "src/components/ui/resizable.tsx": 2,
  "src/components/ui/scroll-area.tsx": 2,
  "src/components/ui/select.tsx": 5,
  "src/components/ui/sheet.tsx": 5,
  "src/components/ui/table.tsx": 4,
  "src/pages/landing/components/BackToTopButton.tsx": 2,
  "src/pages/landing/components/FloatingNavigation.tsx": 4,
  "src/pages/landing/components/LandingButtons.tsx": 3,
  "src/pages/landing/components/LandingLogoDock.tsx": 4,
  "src/pages/landing/components/LanguageToggleFixed.tsx": 2,
  "src/pages/landing/components/ScreenshotCarousel.tsx": 7,
  "src/pages/landing/sections/FeaturesSection.tsx": 2,
  "src/pages/landing/sections/TestimonialsSection.tsx": 2,
};

const tokens = (source: string) => findPhysicalDirectionClasses(source).map((hit) => hit.token);

describe("physical-direction Tailwind classes (RTL/LTR mirror)", () => {
  it("no file in src gains physical-direction classes", () => {
    const problems = compareWithLegacy(countPhysicalDirectionClasses("src"), LEGACY_PHYSICAL_DIRECTION_COUNTS);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("fails on the #773 head 13b6c339 bubbles that pinned physical sides behind ltr:/rtl:", () => {
    // Historical lines from 13b6c339e (PR #773). scripts/ai-primitives-rtl.test.ts skips every
    // line that contains "rtl:" or "ltr:", so these passed CI; Yossi caught them in review.
    const source = `
    <Bubble align="start" variant="outline" data-speaker="assistant" className="ltr:mr-auto rtl:mr-auto max-w-[85%]">
    <Bubble align="end" variant="default" data-speaker="user" className="ltr:ml-auto rtl:ml-auto max-w-[85%]">
`;
    expect(tokens(source)).toEqual(["ltr:mr-auto", "rtl:mr-auto", "ltr:ml-auto", "rtl:ml-auto"]);
  });

  it("fails on the #700 (668ab814a) date-picker additions", () => {
    const source = `
          className={cn("bg-background pr-10", compact && "h-8 pr-9")}
          className={cn("absolute top-1/2 right-2 size-7 -translate-y-1/2 p-0", compact && "touch-target right-1 size-6")}
        caption: "text-right font-bold",
`;
    expect(tokens(source)).toEqual(["pr-10", "pr-9", "right-2", "right-1", "text-right"]);
  });

  it("fails on the hand-mirrored margin copied through #697 and #720", () => {
    const source = `<ListFilter className="ml-2 rtl:ml-0 rtl:mr-2 h-4 w-4 opacity-50" />`;
    expect(tokens(source)).toEqual(["ml-2", "rtl:ml-0", "rtl:mr-2"]);
  });

  it("accepts logical classes and non-direction utilities", () => {
    const source = `<div className="ms-2 me-auto ps-3 pe-1 start-0 end-2 text-start text-end rounded-s-md border-e rtl:rotate-180 space-x-2 translate-x-1 inset-x-0" />`;
    expect(tokens(source)).toEqual([]);
  });

  it("reports a gained class and a stale legacy entry", () => {
    expect(compareWithLegacy({}, { "src/gone.tsx": 2 })).toEqual([
      "src/gone.tsx now has 0 physical-direction classes; lower its entry in LEGACY_PHYSICAL_DIRECTION_COUNTS (scripts/physical-direction-classes.test.ts) from 2 to 0.",
    ]);
  });
});
