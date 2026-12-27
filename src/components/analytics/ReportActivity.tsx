import type { Transaction } from "@/types/transaction";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SlidingToggleGroup } from "@/components/ui/sliding-toggle-group";
import {
  type AnalyticsState,
  useReportRequest,
} from "@/hooks/useAnalyticsReport";
import { useReportLabels } from "@/hooks/useReportLabels";
import { family, total, type Report } from "@/lib/analytics/report";
import { fetchReportRows } from "@/lib/data-layer/report.service";
import { addIsoDays, getCalendarAdapter } from "@/lib/calendar";
import { parseLocalDate } from "@/lib/utils/local-date";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { cn } from "@/lib/utils";
import {
  formatHeatmapMonthTick,
  formatHeatmapYearLabel,
} from "./transaction-heatmap.utils";
import { Amount, Sensitive, type OpenDetail } from "./report-ui";

const shades = [
  "bg-muted",
  "bg-primary/25",
  "bg-primary/40",
  "bg-primary/70",
  "bg-primary",
];
export function ReportActivity({
  state,
  report,
  open,
}: {
  state: AnalyticsState;
  report: Report;
  open: OpenDetail;
}) {
  const { calendar, dates, today, id, currency } = state;
  const { date, t, i18n, fmt } = useReportLabels();
  const adapter = getCalendarAdapter(calendar);
  const [offset, step] = useState(0);
  const {
    activityKind: kind,
    activityMeasure: measure,
    activityLayout: layout,
  } = state.view;
  const [limit, more] = useState(14);
  const [highlight, mark] = useState<string>();
  const [visible, show] = useState(
    typeof IntersectionObserver === "undefined" &&
      typeof window !== "undefined",
  );
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          show(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const { range } = dates;
  const year = adapter.fromIsoDate(range.endDate).year + offset;
  const first = adapter.toIsoDate({ year, month: 1, day: 1 });
  const next = adapter.toIsoDate({ year: year + 1, month: 1, day: 1 });
  const last = next > today ? today : addIsoDays(next, -1);
  const covered = first >= range.startDate && last <= range.endDate;
  const load = useCallback(
    () =>
      !visible || covered
        ? null
        : (signal: AbortSignal) =>
            fetchReportRows({ startDate: first, endDate: last }, id, signal),
    [visible, covered, id, first, last],
  );
  const request = useReportRequest(load, state.version);
  const rows = covered ? report.current.rows : request.value;
  const mixed = rows?.some((r) => r.currency !== currency);
  const { days, max } = useMemo(() => {
    const days = new Map<string, Transaction[]>();
    for (const r of rows ?? []) {
      if (
        r.date < first ||
        r.date > last ||
        !family(r) ||
        (kind !== "all" && family(r) !== kind)
      )
        continue;
      const list = days.get(r.date) ?? [];
      list.push(r);
      days.set(r.date, list);
    }
    const max = Array.from(days.values()).reduce(
      (m, list) => Math.max(m, measure === "count" ? list.length : total(list)),
      0,
    );
    return { days, max };
  }, [rows, kind, measure, first, last]);
  const weeks = useMemo(() => {
    const grid: string[][] = [];
    for (
      let start = addIsoDays(first, -parseLocalDate(first).getDay());
      start < next;
      start = addIsoDays(start, 7)
    ) {
      grid.push(Array.from({ length: 7 }, (_, i) => addIsoDays(start, i)));
    }
    return grid;
  }, [first, next]);
  const activeDays = [...days.keys()].sort().reverse();
  const focusDay = highlight && days.has(highlight) ? highlight : activeDays[0];
  const scroller = useRef<HTMLDivElement>(null);
  const latest = activeDays[0];
  const direction = i18n.dir();
  // Keep the last recorded week visible in a narrow, horizontally scrollable year.
  useEffect(() => {
    const el = scroller.current;
    const target = el?.querySelector('button[tabindex="0"]');
    if (!el || !target || el.scrollWidth <= el.clientWidth) return;
    const inner = target.getBoundingClientRect(),
      outer = el.getBoundingClientRect();
    el.scrollLeft += inner.left - outer.left + (inner.width - outer.width) / 2;
  }, [latest, layout, direction]);
  const descriptions = useMemo(
    () =>
      new Map(
        Array.from(days, ([day, list]) => [
          day,
          date(day) +
            " · " +
            t("analytics.report.entries", { n: list.length }) +
            " · " +
            fmt(total(list)),
        ]),
      ),
    [days, date, t, fmt],
  );
  const describe = (day: string) => descriptions.get(day);

  function drill(day: string) {
    const entries = days.get(day);
    if (entries) open({ title: date(day), rows: entries, kind: "day" });
  }
  return (
    <Card ref={host} className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-xl font-bold">
          <CalendarDays className="size-5 text-primary" />
          {t("analytics.report.activity")}
        </h3>
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label={t("analytics.report.prevYear")}
            disabled={first <= "1960-01-01"}
            onClick={() => step(offset - 1)}
          >
            <ChevronRight className="ltr:rotate-180" />
          </Button>
          <Sensitive className="font-bold">
            {formatHeatmapYearLabel(String(year), calendar)}
          </Sensitive>
          <Button
            size="icon"
            variant="outline"
            aria-label={t("analytics.report.nextYear")}
            disabled={next > today}
            onClick={() => step(offset + 1)}
          >
            <ChevronLeft className="ltr:rotate-180" />
          </Button>
        </div>
        <SlidingToggleGroup
          dir={i18n.dir()}
          value={layout}
          onValueChange={(activityLayout) => state.patch({ activityLayout })}
          size="compact"
          ariaLabel={t("analytics.report.activity")}
          options={[
            { value: "grid", label: t("analytics.report.grid") },
            { value: "list", label: t("analytics.report.list") },
          ]}
        />
      </div>
      <p className="mt-1 text-sm text-foreground/75">
        {t("analytics.report.annualMap")}
      </p>
      <div className="my-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(["all", "income", "expenses", "donations"] as const).map((k) => (
            <Button
              key={k}
              variant={kind === k ? "default" : "ghost"}
              size="sm"
              aria-pressed={kind === k}
              onClick={() => state.patch({ activityKind: k })}
            >
              {k === "all"
                ? t("analytics.heatmap.typeAll")
                : t("analytics.report." + k)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {t("analytics.report.shade")}
          <SlidingToggleGroup
            dir={i18n.dir()}
            value={measure}
            onValueChange={(activityMeasure) =>
              state.patch({ activityMeasure })
            }
            size="compact"
            ariaLabel={t("analytics.report.shade")}
            options={[
              { value: "count", label: t("analytics.report.count") },
              { value: "amount", label: t("analytics.report.amount") },
            ]}
          />
        </div>
      </div>
      {request.failed && !covered ? (
        <Button onClick={request.retry}>{t("analytics.report.retry")}</Button>
      ) : mixed ? (
        <p role="alert">{t("analytics.report.mixed")}</p>
      ) : !rows ? (
        <Skeleton className="h-48" />
      ) : layout === "grid" ? (
        <>
          <div ref={scroller} className="overflow-x-auto py-1" dir={i18n.dir()}>
            <div className="flex min-w-max gap-1.5">
              <div className="flex flex-col gap-1 pt-6">
                {Array.from({ length: 7 }, (_, i) => (
                  <span className="h-4 text-xs" key={i}>
                    {i % 2 === 0 ? t("analytics.heatmap.weekdays." + i) : ""}
                  </span>
                ))}
              </div>
              <div
                role="group"
                aria-label={t("analytics.report.grid")}
                className="flex flex-1 justify-between gap-[3px]"
                onMouseLeave={() => mark(undefined)}
                onBlur={() => mark(undefined)}
              >
                {weeks.map((week) => {
                  const monthStart = week.find(
                    (d) =>
                      d >= first &&
                      d < next &&
                      adapter.fromIsoDate(d).day === 1,
                  );
                  return (
                    <div key={week[0]} className="flex w-4 flex-col gap-1">
                      <span className="h-5 whitespace-nowrap text-xs">
                        {monthStart
                          ? formatHeatmapMonthTick(
                              monthStart,
                              calendar,
                              i18n.language.startsWith("he") ? "he" : "en",
                            )
                          : ""}
                      </span>
                      {week.map((day) => {
                        const list = days.get(day);
                        if (!list)
                          return (
                            <span
                              key={day}
                              className={cn(
                                "size-4 rounded-[4px]",
                                day < first || day >= next
                                  ? "invisible"
                                  : day > last
                                    ? "border border-dashed"
                                    : shades[0],
                              )}
                            />
                          );
                        const pct = max
                          ? (measure === "count" ? list.length : total(list)) /
                            max
                          : 0;
                        const shade =
                          pct < 0.15 ? 1 : pct < 0.35 ? 2 : pct < 0.65 ? 3 : 4;
                        return (
                          <button
                            key={day}
                            {...PH_SENSITIVE_PROPS}
                            className={cn(
                              PH_SENSITIVE_PROPS.className,
                              "size-4 rounded-[4px] outline-offset-2 motion-safe:transition-transform hover:scale-125 hover:ring-1 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring",
                              shades[shade],
                            )}
                            tabIndex={day === activeDays[0] ? 0 : -1}
                            aria-label={describe(day)}
                            title={describe(day)}
                            onMouseEnter={() => mark(day)}
                            onFocus={() => mark(day)}
                            onClick={() => drill(day)}
                            onKeyDown={(e) => {
                              if (
                                ![
                                  "ArrowLeft",
                                  "ArrowRight",
                                  "ArrowUp",
                                  "ArrowDown",
                                  "Home",
                                  "End",
                                ].includes(e.key)
                              )
                                return;
                              e.preventDefault();
                              const buttons = Array.from(
                                e.currentTarget
                                  .closest('[role="group"]')
                                  ?.querySelectorAll("button") ?? [],
                              );
                              const step =
                                e.key === "ArrowUp"
                                  ? -1
                                  : e.key === "ArrowDown"
                                    ? 1
                                    : (e.key === "ArrowRight") ===
                                        (i18n.dir() === "ltr")
                                      ? 1
                                      : -1;
                              const index =
                                e.key === "Home"
                                  ? 0
                                  : e.key === "End"
                                    ? buttons.length - 1
                                    : buttons.indexOf(e.currentTarget) + step;
                              buttons[index]?.focus();
                            }}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            {focusDay && (
              <button
                onClick={() => drill(focusDay)}
                className="min-h-10 text-start text-primary underline underline-offset-4"
              >
                <Sensitive>{describe(focusDay)}</Sensitive>
              </button>
            )}
            <div className="flex items-center gap-1 text-xs">
              {t("analytics.heatmap.legendLow")}
              {shades.map((s) => (
                <span key={s} className={cn("size-3 rounded-sm", s)} />
              ))}
              {t("analytics.heatmap.legendHigh")}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {activeDays.slice(0, limit).map((day) => (
              <button
                key={day}
                className="flex flex-wrap justify-between gap-1 rounded-lg border p-3 text-start text-sm hover:border-primary"
                onClick={() => drill(day)}
              >
                <Sensitive>
                  {date(day)} ·{" "}
                  {t("analytics.report.entries", { n: days.get(day)?.length })}
                </Sensitive>
                <Amount value={total(days.get(day) ?? [])} />
              </button>
            ))}
          </div>
          {activeDays.length > limit && (
            <Button variant="link" onClick={() => more(limit + 28)}>
              {t("analytics.report.more")}
            </Button>
          )}
        </>
      )}
      {rows && !mixed && !activeDays.length && (
        <p className="text-sm">{t("analytics.heatmap.noData")}</p>
      )}
    </Card>
  );
}
