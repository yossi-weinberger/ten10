import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { type Report } from "@/lib/analytics/report";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import type { AnalyticsState } from "@/hooks/useAnalyticsReport";
import { logger } from "@/lib/logger";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Sensitive } from "./report-ui";

export function ReportExport({
  report,
  state,
  onClose,
  onBusy,
}: {
  report: Report;
  state: AnalyticsState;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [privateMode, hide] = useState(true);
  const { t, i18n, date, label, fmt, currency } = useReportLabels();
  const { view, dates, calendar } = state;
  const range =
    (view.filters.selection === "all"
      ? t("dateRange.all")
      : date(dates.range.startDate, view.filters.selection === "maaser")) +
    " – " +
    date(dates.range.endDate, view.filters.selection === "maaser");
  const title =
    t("analytics.report." + view.mode) +
    (view.filters.selection === "maaser"
      ? " · " + t("analytics.report.maaser")
      : "");
  async function save() {
    onBusy(true);
    onClose();
    const id = toast.loading(t("analytics.pdfGenerating"));
    try {
      const { generateAnalyticsPdf } =
        await import("@/lib/analytics/export-pdf");
      const result = await generateAnalyticsPdf({
        report,
        mode: view.mode,
        byNote: view.byNote,
        chart: view.chart,
        paymentChart: view.paymentChart,
        family: view.family,
        more: view.more,
        byChange: view.byChange,
        privateMode,
        t,
        label,
        fmt,
        title,
        range,
        previous: dates.previous
          ? date(dates.previous.startDate) +
            " – " +
            date(dates.previous.endDate)
          : null,
        currency,
        calendar: t(
          calendar === "hebrew"
            ? "dateRange.calendarHebrew"
            : "dateRange.calendarGregorian",
        ),
        language: i18n.language,
        rtl: i18n.dir() === "rtl",
        end: dates.range.endDate,
      });
      if (result.saved) {
        toast.success(t("analytics.pdfExported"), { id });
        trackProductEvent("analytics_pdf_exported", {
          chart_count: result.charts,
        });
      } else toast.dismiss(id);
      trackProductEvent("analytics_export_result", {
        mode: view.mode,
        chart_count: result.charts,
        status: result.saved ? "success" : "cancelled",
      });
    } catch (error) {
      logger.error("Analytics export failed", error);
      toast.error(t("analytics.pdfExportError"), { id });
      trackProductEvent("analytics_export_result", {
        mode: view.mode,
        chart_count: 0,
        status: "failed",
      });
    } finally {
      onBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent dir={i18n.dir()}>
        <DialogTitle>
          {t("analytics.exportPdf")} · {title}
        </DialogTitle>
        <DialogDescription>
          <Sensitive>{range}</Sensitive>
          <br />
          {t("analytics.report.pdfDesign")}
        </DialogDescription>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={privateMode}
            onCheckedChange={(v) => hide(v === true)}
          />
          {t("analytics.report.hide")}
        </label>
        <p className="text-sm">{t("analytics.report.scope")}</p>
        <Button onClick={save}>{t("analytics.exportPdf")}</Button>
      </DialogContent>
    </Dialog>
  );
}
