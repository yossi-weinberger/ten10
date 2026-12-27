import { useState } from "react";
import {
  CalendarClock,
  ChevronLeft,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { addIsoDays } from "@/lib/calendar";
import {
  difference,
  family,
  grouped,
  total,
  upcoming,
  type Report,
} from "@/lib/analytics/report";
import { cn } from "@/lib/utils";
import { type AnalyticsState } from "@/hooks/useAnalyticsReport";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Amount, Sensitive, type OpenDetail } from "./report-ui";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
export function Comparison({
  report,
  state,
  open,
}: {
  report: Report;
  state: AnalyticsState;
  open: OpenDetail;
}) {
  const { t, label, date } = useReportLabels();
  const { previous, current } = report;
  const { dates, view, choose } = state;
  const { selection } = view.filters;
  const group = view.mode === "tithe" ? "donations" : view.family;
  const field =
    group === "donations"
      ? view.byNote
        ? "description"
        : "recipient"
      : "category";
  const now = current.by[group],
    then = previous?.by[group];
  const missing = now.filter((r) => !r[field]?.trim());
  const delta = difference(current[group], previous?.[group] ?? null);
  const biggest =
    then?.length && now.length
      ? grouped(now, then, field)
          .filter((g) => g.change?.amount)
          .sort(
            (a, b) => Math.abs(b.change!.amount) - Math.abs(a.change!.amount),
          )[0]
      : undefined;

  return (
    <section className="flex flex-col gap-3 border-s-4 border-accent bg-card px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="min-w-0">
        {!now.length && !then?.length ? (
          <p>
            {t("analytics.report." + group)} · {t("analytics.report.none")}
          </p>
        ) : (
          <h3 className="flex flex-wrap items-baseline gap-x-2 font-bold">
            {t("analytics.report." + group)} ·
            {delta && then?.length && now.length ? (
              <>
                <span>
                  {delta.amount > 0
                    ? t("analytics.increase")
                    : delta.amount < 0
                      ? t("analytics.decrease")
                      : t("analytics.noChange")}
                </span>
                {delta.amount !== 0 && (
                  <>
                    <Amount value={Math.abs(delta.amount)} />
                    {delta.percent !== null && (
                      <Sensitive>
                        <bdi dir="ltr">
                          ({Math.abs(delta.percent).toFixed(1)}%)
                        </bdi>
                      </Sensitive>
                    )}
                  </>
                )}
              </>
            ) : (
              <Amount value={current[group]} />
            )}
          </h3>
        )}
        {dates.previous && (!!now.length || !!then?.length) && (
          <p className="text-sm">
            {!now.length
              ? t("analytics.report.noCurrent")
              : !then?.length
                ? t("analytics.report.noPrevious")
                : t("analytics.report.against")}{" "}
            <Sensitive>
              <bdi>{date(dates.previous.startDate)}</bdi> –{" "}
              <bdi>{date(dates.previous.endDate)}</bdi>
            </Sensitive>{" "}
            {!!then?.length && (
              <>
                {" "}
                · <Amount value={previous?.[group] ?? 0} />
              </>
            )}
          </p>
        )}
        {(selection === "month" || selection === "custom") && (
          <Button
            className="h-auto whitespace-normal px-0 py-2 text-start text-sm text-primary underline underline-offset-4"
            size="sm"
            variant="link"
            aria-pressed={!!view.filters.seasonal}
            onClick={() =>
              choose({ ...view.filters, seasonal: !view.filters.seasonal })
            }
          >
            {t(
              view.filters.seasonal
                ? "analytics.report.standard"
                : "analytics.report.seasonal",
            )}
          </Button>
        )}
      </div>
      <div className="flex min-w-0 flex-wrap gap-x-5">
        {biggest && (
          <button
            className="min-h-10 min-w-0 text-start text-sm"
            onClick={() =>
              open({
                kind: "category",
                title: label(field, biggest.key, group),
                rows: biggest.rows,
                prior: biggest.prior,
              })
            }
          >
            {t("analytics.report.driver")} ·{" "}
            <Sensitive className="break-words text-primary underline">
              <bdi>{label(field, biggest.key, group)}</bdi>
            </Sensitive>{" "}
            <Amount signed value={biggest.change!.amount} />
          </button>
        )}
        {missing.length > 0 && (!biggest || biggest.key !== "") && (
          <button
            className="min-h-10 text-start text-sm text-primary underline"
            onClick={() =>
              open({
                kind: "category",
                title: label(field, "", group),
                rows: missing,
              })
            }
          >
            {label(field, "", group)} ·{" "}
            <Sensitive>
              {t("analytics.report.entries", { n: missing.length })}
            </Sensitive>{" "}
            · <Amount value={total(missing)} />{" "}
            {current[group] > 0 && (
              <Sensitive>
                <bdi dir="ltr">
                  ({((100 * total(missing)) / current[group]).toFixed(1)}%)
                </bdi>
              </Sensitive>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
export function Schedule({ state }: { state: AnalyticsState }) {
  const { schedule, today, currency } = state;
  const { t, date } = useReportLabels();
  const [all, show] = useState(false);
  if (schedule.failed)
    return (
      <Button variant="outline" onClick={schedule.retry}>
        {t("analytics.report.retryOrders")}
      </Button>
    );
  if (!schedule.value) return <p role="status">{t("analytics.loading")}</p>;
  const { orders, posted } = schedule.value;
  const items = upcoming(orders, posted, today);
  const next = items.filter((i) => i.date >= today);
  const mixed = items.some((i) => i.order.currency !== currency);
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <h3 className="flex items-center gap-2 text-xl font-bold">
        <CalendarClock className="size-5 text-primary" />
        {t("analytics.report.upcoming")}
      </h3>
      <p className="mt-1 text-sm text-foreground/75">
        {t("analytics.report.forecast")}
      </p>
      {!items.length && (
        <p className="mt-4 text-sm">{t("analytics.report.noSchedule")}</p>
      )}
      {mixed ? (
        <p role="alert">{t("analytics.report.mixed")}</p>
      ) : (
        <>
          {next.length > 0 && (
            <div className="my-4 grid grid-cols-2 divide-x divide-border rounded-xl bg-card py-3 rtl:divide-x-reverse">
              {[0, 7].map((k) => {
                const start = addIsoDays(today, k),
                  end = addIsoDays(start, 6);
                const rows = next
                  .filter((i) => i.date >= start && i.date <= end)
                  .map((i) => i.order);
                return (
                  <div className="min-w-0 px-3" key={k}>
                    <span className="block text-sm">
                      {k
                        ? t("analytics.report.second")
                        : t("analytics.report.first")}
                    </span>
                    <Amount
                      signed
                      className="block break-words text-lg"
                      value={
                        total(rows.filter((r) => family(r) === "income")) -
                        total(rows.filter((r) => family(r) !== "income"))
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
          {items
            .slice(0, all ? undefined : 4)
            .map(({ order, date: due, remaining }) => {
              const inflow = family(order) === "income";
              const Icon = inflow ? ArrowDownLeft : ArrowUpRight;
              return (
                <div
                  key={order.id + due}
                  className="flex flex-wrap items-center gap-3 border-b py-3 last:border-0"
                >
                  <Icon
                    className={cn(
                      "size-4",
                      inflow ? "text-primary" : "text-foreground/70",
                    )}
                  />
                  <Sensitive className="min-w-0 flex-1 break-words">
                    <bdi className="font-semibold">
                      {order.recipient ||
                        order.description ||
                        t("analytics.report.types." + order.type)}
                    </bdi>
                    <span className="block text-sm text-foreground/75">
                      <bdi>{date(due)}</bdi> ·{" "}
                      {t("analytics.report." + family(order))}
                      {remaining != null && (
                        <>
                          {" "}
                          ·{" "}
                          {remaining === 1
                            ? t("analytics.report.final")
                            : t("analytics.report.remaining", { n: remaining })}
                        </>
                      )}
                      {due < today && <> · {t("analytics.report.overdue")}</>}
                    </span>
                  </Sensitive>
                  <Amount signed value={order.amount * (inflow ? 1 : -1)} />
                </div>
              );
            })}
          {items.length > 4 && (
            <Button variant="link" onClick={() => show(!all)}>
              {all ? t("analytics.report.less") : t("analytics.report.more")}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
export function ReportFeedback() {
  const { t } = useReportLabels();
  const [sent, set] = useState(false);
  const [sample] = useState(() => Math.random() < 0.2);
  if (!sample) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2 text-sm"
      role="status"
    >
      {sent ? (
        t("analytics.report.thanks")
      ) : (
        <>
          {t("analytics.report.question")}
          {(["yes", "partly", "no"] as const).map((answer) => (
            <Button
              key={answer}
              variant="outline"
              onClick={() => {
                set(true);
                trackProductEvent("analytics_answer_feedback", { answer });
              }}
            >
              {t("analytics.report." + answer)}
            </Button>
          ))}
        </>
      )}
    </div>
  );
}
export function ActivityDays({
  report,
  open,
}: {
  report: Report;
  open: OpenDetail;
}) {
  const { t, date } = useReportLabels();
  const [limit, expand] = useState(14);
  const [measure, set] = useState<"amount" | "count">("amount");
  const [kind, filter] = useState("all");
  const days = new Map<string, typeof report.current.rows>();
  for (const r of report.current.rows) {
    if (!family(r) || (kind !== "all" && family(r) !== kind)) continue;
    const list = days.get(r.date) ?? [];
    list.push(r);
    days.set(r.date, list);
  }
  const values = Array.from(days, ([day, rows]) => ({
    day,
    rows,
    value: measure === "count" ? rows.length : total(rows),
  }));
  const max = values.reduce((v, r) => Math.max(v, r.value), 1);
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <h3 className="mb-2 text-xl font-bold">
        {t("analytics.report.activity")}
      </h3>
      <div className="flex flex-wrap gap-1">
        {["all", "income", "expenses", "donations"].map((k) => (
          <Button
            variant={kind === k ? "default" : "ghost"}
            key={k}
            size="sm"
            aria-pressed={kind === k}
            onClick={() => filter(k)}
          >
            {k === "all"
              ? t("analytics.heatmap.typeAll")
              : t("analytics.report." + k)}
          </Button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-sm">{t("analytics.report.shade")}</span>
        {(["amount", "count"] as const).map((k) => (
          <Button
            key={k}
            aria-pressed={measure === k}
            onClick={() => set(k)}
            variant={k === measure ? "secondary" : "ghost"}
            size="sm"
          >
            {t("analytics.report." + k)}
          </Button>
        ))}
      </div>
      {!values.length && <p className="mt-4">{t("analytics.report.none")}</p>}
      <div className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {values.slice(0, limit).map(({ day, rows, value }) => (
          <button
            {...PH_SENSITIVE_PROPS}
            key={day}
            className={cn(
              PH_SENSITIVE_PROPS.className,
              "flex flex-wrap items-center gap-2 rounded-md border px-2 py-3 text-start text-sm hover:border-primary",
            )}
            onClick={() => open({ title: date(day), rows, kind: "day" })}
          >
            <span
              className="size-4 rounded-sm bg-primary"
              style={{ opacity: 0.12 + (0.88 * value) / max }}
            />
            <bdi>{date(day)}</bdi>{" "}
            <span className="ms-auto">
              {measure === "count" ? (
                t("analytics.report.entries", { n: value })
              ) : (
                <Amount value={value} />
              )}
            </span>
            <ChevronLeft className="size-4 ltr:rotate-180" />
          </button>
        ))}
      </div>
      {values.length > limit && (
        <Button variant="link" onClick={() => expand(limit + 28)}>
          {t("analytics.report.more")}
        </Button>
      )}
    </Card>
  );
}
