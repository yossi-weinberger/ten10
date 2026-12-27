import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  GoalCalculator,
  SpendingHistory,
} from "@/components/analytics/ReportPlanning";
import { ChevronDown } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePlatform } from "@/contexts/PlatformContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCalendarAdapter } from "@/lib/calendar";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import { type Report } from "@/lib/analytics/report";
import { useAnalyticsReport } from "@/hooks/useAnalyticsReport";
import { ReportHeader } from "@/components/analytics/ReportHeader";
import { ReportSummary } from "@/components/analytics/ReportSummary";
import { ReportDetails } from "@/components/analytics/ReportDetails";
import { ReportExport } from "@/components/analytics/ReportExport";
import {
  PostedOrders,
  ReportBreakdown,
} from "@/components/analytics/ReportBreakdown";
import {
  Comparison,
  Schedule,
  ActivityDays,
  ReportFeedback,
} from "@/components/analytics/ReportContext";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Sensitive, type Detail } from "@/components/analytics/report-ui";

export function AnalyticsPage() {
  const { user } = useAuth(),
    { platform } = usePlatform();
  return <ReportPage key={platform + ":" + user?.id} />;
}
function ReportPage() {
  const { container, ...state } = useAnalyticsReport();
  const { data, view, dates, patch, choose, platform, calendar } = state;
  const { t, i18n, date } = useReportLabels();
  const [detail, setDetail] = useState<{ report: Report; item: Detail }>();
  const focus = useRef<HTMLElement | null>(null);
  const [exporting, setExport] = useState(false);
  const [busy, setBusy] = useState(false);
  const { report, mixed, last } = data.value ?? {};
  const empty = report?.current.rows.length === 0;
  const valid = report && !mixed && report.verified;
  const annual = view.filters.selection === "maaser";
  function open(item: Detail) {
    if (!report) return;
    focus.current = document.activeElement as HTMLElement;
    setDetail({ report, item });
    trackProductEvent("analytics_detail_opened", { kind: item.kind });
  }
  function close() {
    setDetail(undefined);
    requestAnimationFrame(() => focus.current?.focus({ preventScroll: true }));
  }
  return (
    <div
      className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-10"
      dir={i18n.dir()}
      ref={container}
    >
      <ReportHeader
        state={state}
        disabled={!valid || busy}
        onExport={() => setExport(true)}
      />
      {view.filters.seasonal && !dates.previous && (
        <p role="status">{t("analytics.report.invalidSeason")}</p>
      )}
      {annual && <p className="text-sm">{t("analytics.report.annual")}</p>}
      {data.failed || mixed || (report && !report.verified) ? (
        <div role="alert" className="rounded-xl border bg-card p-5">
          <p>
            {mixed
              ? t("analytics.report.mixed")
              : data.failed
                ? t("analytics.error")
                : t("analytics.report.mismatch")}
          </p>
          <Button variant="outline" className="mt-3" onClick={data.retry}>
            {t("analytics.report.retry")}
          </Button>
        </div>
      ) : !report ? (
        <div role="status">
          <span className="sr-only">{t("analytics.loading")}</span>
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          {empty && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
              <p>{t("analytics.report.empty")}</p>
              <Button asChild>
                <Link to="/add-transaction">{t("analytics.report.add")}</Link>
              </Button>
              {last && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const adapter = getCalendarAdapter(calendar);
                    choose({
                      selection: "custom",
                      offset: 0,
                      custom: {
                        startDate: adapter.startOfMonth(last),
                        endDate: adapter.endOfMonth(last),
                      },
                    });
                  }}
                >
                  {t("analytics.report.last")}{" "}
                  <Sensitive>{date(last)}</Sensitive>
                </Button>
              )}
            </div>
          )}
          <Sensitive className="sr-only">
            <span role="status">
              {date(dates.range.endDate)} ·{" "}
              {t("analytics.report.entries", { n: report.current.rows.length })}
            </span>
          </Sensitive>
          <ReportSummary
            report={report}
            mode={view.mode}
            asOf={date(dates.range.endDate)}
            open={open}
          />
          {!empty && <Comparison report={report} state={state} open={open} />}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {!empty && (
              <ReportBreakdown
                key={
                  view.mode + view.family + view.byNote + dates.range.startDate
                }
                report={report}
                state={state}
                open={open}
              />
            )}
            {(!annual || view.filters.offset === 0) && (
              <Schedule state={state} />
            )}
          </div>
          {!empty && (
            <>
              <Button
                variant="outline"
                className="min-h-12 h-auto whitespace-normal"
                aria-expanded={view.more}
                aria-controls="more-analysis"
                onClick={() => patch({ more: !view.more })}
              >
                {t("analytics.report.explore")}
                <ChevronDown className={view.more ? "rotate-180" : ""} />
              </Button>
              <div id="more-analysis" hidden={!view.more}>
                {view.more && (
                  <div className="grid items-start gap-4 lg:grid-cols-2">
                    {view.mode === "household" && (
                      <>
                        <SpendingHistory state={state} open={open} />
                        <GoalCalculator />
                      </>
                    )}
                    <PostedOrders report={report} open={open} />
                    {!!report.current.by.expenses.length && (
                      <ReportBreakdown
                        payment
                        report={report}
                        state={state}
                        open={open}
                      />
                    )}
                    <div className="lg:col-span-2">
                      <ActivityDays
                        key={dates.range.startDate}
                        report={report}
                        open={open}
                      />
                    </div>
                  </div>
                )}
              </div>
              {platform === "web" && <ReportFeedback />}
            </>
          )}
          {detail?.report === report && (
            <ReportDetails
              detail={detail.item}
              close={close}
              refresh={state.reload}
            />
          )}
          {exporting && (
            <ReportExport
              report={report}
              state={state}
              onClose={() => setExport(false)}
              onBusy={setBusy}
            />
          )}
        </>
      )}
    </div>
  );
}
