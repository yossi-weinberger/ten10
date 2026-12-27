import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { getCalendarAdapter } from "@/lib/calendar";
import { useEffectiveCalendarType } from "@/lib/calendar/calendar-preview";
import { useDisplayDate } from "@/lib/calendar/use-display-date";
import { useDonationStore } from "@/lib/store";
import { formatCurrency } from "@/lib/utils/currency";
import { formatCategory } from "@/lib/category-registry";
import { formatPaymentMethod } from "@/lib/payment-methods";
import { type Family, type GroupField, round } from "@/lib/analytics/report";
export function useReportLabels() {
  const { t, i18n } = useTranslation("dashboard");
  const display = useDisplayDate();
  const currency = useDonationStore((s) => s.settings.defaultCurrency);
  const fmt = useCallback(
    (v: number) => formatCurrency(round(v), currency, i18n.language),
    [currency, i18n.language],
  );
  const signed = (v: number) => (v > 0 ? "+" : "") + fmt(v);
  const calendar = useEffectiveCalendarType();
  const date = useCallback(
    (iso: string, both = false) => {
      const dates = display(iso, "numeric");
      if (both && !dates.secondary)
        dates.secondary =
          calendar === "hebrew"
            ? iso.split("-").reverse().join("/")
            : getCalendarAdapter("hebrew").formatDate(
                iso,
                i18n.language.startsWith("he") ? "he" : "en",
                "long",
              );
      return [dates.primary, dates.secondary].filter(Boolean).join(" · ");
    },
    [calendar, display, i18n.language],
  );
  const label = (field: GroupField, key: string, group: Family) => {
    if (!key) return t("analytics.report.missing." + field);
    if (field === "category")
      return (
        formatCategory(
          group === "income" ? "income" : "expense",
          key,
          i18n.language,
        ) || key
      );
    if (field === "payment_method")
      return formatPaymentMethod(
        key,
        i18n.language,
        t("analytics.paymentMethods.other"),
      );
    return key;
  };
  return { fmt, signed, date, label, t, i18n, currency };
}
