import { ChartViewToggle } from "./ChartViewToggle";
import { ReportPie } from "./ReportPie";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { ChevronLeft, ArrowDownUp, ListFilter, Repeat2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SlidingToggleGroup } from "@/components/ui/sliding-toggle-group";
import type { AnalyticsState } from "@/hooks/useAnalyticsReport";
import {
  grouped,
  upcoming,
  families,
  historicalShare,
  total,
  type GroupField,
  type Family,
  type Report,
} from "@/lib/analytics/report";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { cn } from "@/lib/utils";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Amount, Sensitive, type OpenDetail } from "./report-ui";

type Props = { state: AnalyticsState; report: Report; open: OpenDetail };
export function ReportBreakdown({
  state,
  report,
  open,
  payment = false,
}: Props & { payment?: boolean }) {
  const { view, patch, dates } = state;
  const { t, i18n, date, label } = useReportLabels();
  const reduced = useReducedMotion();
  const [expanded, expand] = useState(false);
  const giving = view.mode === "tithe" && !payment;
  const group: Family = payment
    ? "expenses"
    : giving
      ? "donations"
      : view.family;
  const field: GroupField = payment
    ? "payment_method"
    : giving
      ? view.byNote
        ? "description"
        : "recipient"
      : "category";
  const before = report.previous?.by[group];
  const canCompare = !!before?.length;
  const changes = view.byChange && canCompare && !payment;
  const groups = grouped(
    report.current.by[group],
    canCompare ? before : undefined,
    field,
  ).filter((g) => g.rows.length || changes);
  if (changes)
    groups.sort(
      (a, b) =>
        Math.abs(b.change?.amount ?? 0) - Math.abs(a.change?.amount ?? 0),
    );
  const limit = changes ? 3 : 5;
  const visible = expanded ? groups : groups.slice(0, limit);
  const sum = report.current[group];
  const chart = payment ? view.paymentChart : view.chart;
  const pie = chart === "pie" && !changes && sum > 0;
  const maxChange = groups.reduce(
    (m, g) => Math.max(m, Math.abs(g.change?.amount ?? 0)),
    0,
  );
  const ending = new Set<string>();
  if (giving && field === "recipient" && state.schedule.value) {
    const { orders, posted } = state.schedule.value;
    for (const item of upcoming(orders, posted, state.today)) {
      if (item.remaining === 1 && item.order.recipient)
        ending.add(item.order.recipient.trim());
    }
  }
  const title = payment
    ? t("analytics.paymentMethods.title")
    : giving
      ? t("analytics.report.giving")
      : t("analytics.categories.title");
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6 motion-safe:animate-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-bold">{title}</h3>
        {!payment &&
          (giving ? (
            <SlidingToggleGroup
              dir={i18n.dir()}
              ariaLabel={title}
              size="compact"
              className="w-fit"
              value={field}
              options={[
                { value: "recipient", label: t("analytics.report.recipient") },
                {
                  value: "description",
                  label: t("analytics.report.description"),
                },
              ]}
              onValueChange={(v) => patch({ byNote: v === "description" })}
            />
          ) : (
            <SlidingToggleGroup
              dir={i18n.dir()}
              ariaLabel={title}
              className="w-fit"
              size="compact"
              value={view.family}
              onValueChange={(v) => patch({ family: v })}
              options={[
                {
                  value: "expenses",
                  label: t("analytics.categories.tabExpenses"),
                },
                { value: "income", label: t("analytics.categories.tabIncome") },
              ]}
            />
          ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          {t("analytics.report." + group)} · <Amount value={sum} />
        </span>
        {sum > 0 && (
          <ChartViewToggle
            label={title + " · " + t("analytics.report.chartType")}
            value={changes ? "bar" : chart}
            onChange={(v) =>
              patch(
                payment ? { paymentChart: v } : { chart: v, byChange: false },
              )
            }
          />
        )}
        {canCompare && !payment && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 text-primary"
            aria-pressed={changes}
            onClick={() => patch({ byChange: !changes })}
          >
            {changes ? <ListFilter /> : <ArrowDownUp />}
            {changes
              ? t("analytics.report.byAmount")
              : t("analytics.report.byChange")}
          </Button>
        )}
      </div>
      {changes && dates.previous && (
        <div className="mt-2 text-sm">
          {t("analytics.report.against")}{" "}
          <Sensitive>
            <bdi>{date(dates.previous.startDate)}</bdi> –{" "}
            <bdi>{date(dates.previous.endDate)}</bdi>
          </Sensitive>
        </div>
      )}
      {visible.length === 0 && (
        <p className="mt-4 text-sm">{t("analytics.report.none")}</p>
      )}
      {pie && (
        <ReportPie
          groups={groups}
          sum={sum}
          name={(key) => label(field, key, group)}
          open={open}
        />
      )}
      {!pie &&
        visible.map((g, i) => {
          const name = label(field, g.key, group);
          const delta = g.change?.amount ?? 0;
          const pct = changes
            ? maxChange
              ? Math.abs(delta) / maxChange
              : 0
            : sum
              ? g.amount / sum
              : 0;
          return (
            <button
              key={g.key}
              {...PH_SENSITIVE_PROPS}
              id={"break-" + field + i}
              onClick={() =>
                open({
                  title: name,
                  rows: g.rows,
                  prior: canCompare ? g.prior : undefined,
                  kind: "category",
                })
              }
              className={cn(
                PH_SENSITIVE_PROPS.className,
                "group block w-full rounded-md py-3 text-start focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <span className="flex flex-wrap items-baseline gap-x-2">
                <bdi className="min-w-0 flex-1 break-words font-semibold group-hover:text-primary">
                  {name}
                </bdi>
                <Amount value={g.amount} />
                {!changes && sum > 0 && (
                  <bdi dir="ltr" className="text-sm text-foreground/70">
                    {(100 * pct).toFixed(1)}%
                  </bdi>
                )}
                <ChevronLeft className="size-4 self-center text-primary ltr:rotate-180" />
              </span>
              {groups.length > 1 && (
                <span
                  aria-hidden
                  className="my-1.5 block h-2 overflow-hidden rounded-full bg-muted"
                >
                  <motion.span
                    initial={reduced ? false : { width: 0 }}
                    animate={{ width: Math.min(100, 100 * pct) + "%" }}
                    transition={{
                      duration: reduced ? 0 : 0.38,
                      delay: reduced ? 0 : Math.min(i, 5) * 0.035,
                      ease: "easeOut",
                    }}
                    className={cn(
                      "block h-full rounded-full bg-primary",
                      changes && delta < 0 && "bg-accent",
                    )}
                  />
                </span>
              )}
              <span className="flex flex-wrap items-center gap-x-2 text-sm text-foreground/75">
                {changes ? (
                  <>
                    {t("analytics.report.entries", { n: g.rows.length })} ·{" "}
                    {t("analytics.report.before")}{" "}
                    <Amount value={total(g.prior)} /> ·{" "}
                    {delta > 0
                      ? t("analytics.increase")
                      : delta < 0
                        ? t("analytics.decrease")
                        : t("analytics.noChange")}{" "}
                    {!!delta && <Amount value={Math.abs(delta)} />}
                  </>
                ) : (
                  <>
                    {t("analytics.report.entries", { n: g.rows.length })}
                    {giving && (
                      <>
                        {" "}
                        · {t("analytics.report.credited")}{" "}
                        <Amount
                          value={total(
                            g.rows.filter((r) => r.type === "donation"),
                          )}
                        />{" "}
                        · <bdi>{date(g.rows[0].date)}</bdi>
                        {ending.has(g.key) && (
                          <> · {t("analytics.report.ending")}</>
                        )}
                      </>
                    )}
                  </>
                )}
              </span>
            </button>
          );
        })}
      {!pie && groups.length > limit && (
        <Button
          variant="link"
          className="h-auto w-full flex-wrap px-0"
          onClick={() => expand(!expanded)}
        >
          {expanded ? (
            t("analytics.report.less")
          ) : (
            <>
              <Sensitive>
                {t("analytics.report.rest", { n: groups.length - limit })}
              </Sensitive>{" "}
              ·{" "}
              <Amount
                value={total(groups.slice(limit).flatMap((g) => g.rows))}
              />
            </>
          )}
        </Button>
      )}
    </Card>
  );
}
export function PostedOrders({
  report,
  open,
}: {
  report: Report;
  open: OpenDetail;
}) {
  const { t } = useReportLabels();
  const actual = families
    .map((key) => ({ key, ...historicalShare(report.current.by[key]) }))
    .filter((g) => g.sum > 0);
  if (!actual.length) return null;
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <h3 className="flex items-center gap-2 text-xl font-bold">
        <Repeat2 className="size-5 text-primary" />
        {t("analytics.report.posted")}
      </h3>
      {actual.map(({ key, linked, sum, percent, amount }) => (
        <button
          key={key}
          className="mt-3 block w-full rounded-md py-1 text-start focus-visible:ring-2 focus-visible:ring-ring"
          disabled={!linked.length}
          onClick={() =>
            open({
              title: t("analytics.report." + key),
              rows: linked,
              kind: "recurring",
            })
          }
        >
          <span className="flex flex-wrap items-center justify-between gap-x-2">
            <b>{t("analytics.report." + key)}</b>
            <Sensitive>
              <bdi dir="ltr">{percent?.toFixed(1)}%</bdi>
            </Sensitive>
          </span>
          <span
            {...PH_SENSITIVE_PROPS}
            className={cn(
              PH_SENSITIVE_PROPS.className,
              "my-2 block h-2 overflow-hidden rounded-full bg-muted",
            )}
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: (percent ?? 0) + "%" }}
            />
          </span>
          <span className="text-sm">
            <Amount value={amount} /> {t("analytics.report.outOf")}{" "}
            <Amount value={sum} />
          </span>
        </button>
      ))}
      <p className="mt-3 text-sm text-foreground/75">
        {t("analytics.report.postedNote")}
      </p>
    </Card>
  );
}
