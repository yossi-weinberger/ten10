import { motion, useReducedMotion } from "framer-motion";
import { useId, useState, useMemo } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  HeartHandshake,
  Scale,
  Wallet,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  type Mode,
  type Report,
  daySeries,
  families,
  round,
  total,
} from "@/lib/analytics/report";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Amount, Sensitive, type OpenDetail } from "./report-ui";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/types/transaction";

function BalancePath({
  report,
  mode,
  open,
}: {
  report: Report;
  mode: Mode;
  open: OpenDetail;
}) {
  const [cursor, move] = useState<number>();
  const [hover, setHover] = useState<number>();
  const reduced = useReducedMotion();
  const { t, i18n, date, fmt } = useReportLabels();
  const id = useId().replace(/:/g, "");
  const initial = mode === "tithe" ? report.opening.total_balance : 0;
  const sourceRows = report.current.rows;
  const series = useMemo(
    () => daySeries(sourceRows, mode, initial),
    [sourceRows, mode, initial],
  );
  if (!series.length) return null;
  const values = [initial, ...series.map((d) => d.value)];
  const low = values.reduce((a, b) => Math.min(a, b)),
    high = values.reduce((a, b) => Math.max(a, b));
  const points = values.map((value, i) => [
    8 + (384 * i) / (values.length - 1),
    high === low ? 44 : 76 - (64 * (value - low)) / (high - low),
  ]);
  const path = "M" + points.map((p) => p.join(",")).join(" L");
  const index = hover ?? cursor;
  const selected = index === undefined ? undefined : series[index];
  const point = points[selected ? index! + 1 : points.length - 1];
  const closest = (el: HTMLInputElement, x: number) => {
    const rect = el.getBoundingClientRect();
    const pos = (x - rect.x) / rect.width;
    const logical = i18n.dir() === "rtl" ? 1 - pos : pos;
    return Math.max(
      0,
      Math.min(
        series.length - 1,
        Math.round(((400 * logical - 8) * series.length) / 384) - 1,
      ),
    );
  };
  function showDay() {
    if (!selected) return;
    open({
      title: date(selected.date),
      rows: sourceRows.filter(
        (r) =>
          r.date === selected.date &&
          (mode === "tithe" || r.type !== "initial_balance"),
      ),
      kind: "day",
    });
  }
  return (
    <Sensitive className="block">
      <span
        onPointerLeave={() => setHover(undefined)}
        className="relative block rounded-md focus-within:ring-2 focus-within:ring-primary-foreground"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 400 90"
          preserveAspectRatio="none"
          className="h-20 w-full overflow-visible rtl:-scale-x-100"
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity=".29" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[15, 45, 75].map((y) => (
            <path
              key={y}
              d={"M8 " + y + "H392"}
              stroke="currentColor"
              opacity=".22"
              strokeDasharray="2 5"
            />
          ))}
          <path d={path + " L392,90 L8,90 Z"} fill={"url(#" + id + ")"} />
          <motion.path
            key={mode + series[0].date + series[series.length - 1].date}
            initial={reduced ? false : { pathLength: 0.06 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.52, ease: "easeOut" }}
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          {selected && (
            <path
              d={"M" + point[0] + " 2 V88"}
              stroke="currentColor"
              strokeDasharray="3 3"
            />
          )}
          <circle
            cx={point[0]}
            cy={point[1]}
            r="5"
            className="fill-accent stroke-primary"
            strokeWidth="2"
          />
        </svg>
        <input
          className="absolute inset-0 h-full w-full cursor-crosshair opacity-0"
          type="range"
          min={0}
          max={series.length - 1}
          value={selected ? index : series.length - 1}
          aria-label={t("analytics.report.dayBalance")}
          aria-valuetext={
            date((selected ?? series[series.length - 1]).date) +
            " " +
            fmt((selected ?? series[series.length - 1]).value)
          }
          dir={i18n.dir()}
          onPointerMove={(e) => {
            if (e.pointerType !== "touch")
              setHover(closest(e.currentTarget, e.clientX));
          }}
          onPointerDown={(e) => {
            move(closest(e.currentTarget, e.clientX));
          }}
          onClick={(e) => {
            if (e.detail) move(closest(e.currentTarget, e.clientX));
          }}
          onFocus={() => move((old) => old ?? series.length - 1)}
          onBlur={(e) => {
            if (!e.currentTarget.parentElement?.contains(e.relatedTarget))
              move(undefined);
          }}
          onChange={(e) => move(e.target.valueAsNumber)}
          onKeyDown={(e) => {
            setHover(undefined);
            if (e.key === "Enter") {
              e.preventDefault();
              showDay();
            }
            if (e.key === "Escape") move(undefined);
          }}
        />
        {selected && (
          <button
            type="button"
            onClick={showDay}
            className={cn(
              "absolute inset-x-0 bottom-full mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-2 rounded-lg border bg-background px-3 py-1 text-xs text-foreground shadow-md motion-safe:animate-in motion-safe:slide-in-from-bottom-1",
            )}
          >
            <bdi>{date(selected.date)}</bdi>
            <Amount value={selected.value} />
            <span className="text-primary underline">
              {t("analytics.report.openChart")}
            </span>
          </button>
        )}
      </span>
    </Sensitive>
  );
}
export function ReportSummary({
  report,
  mode,
  open,
  asOf,
}: {
  report: Report;
  mode: Mode;
  open: OpenDetail;
  asOf: string;
}) {
  const { t } = useReportLabels();
  const { current, opening, closing, ledger, personal, exempt } = report;
  const tithe = mode === "tithe",
    balance = round(tithe ? closing.total_balance : current.net);
  const title = tithe
    ? balance < 0
      ? t("analytics.report.credit")
      : balance === 0
        ? t("analytics.report.settled")
        : t("analytics.report.due")
    : t("analytics.report.net");
  const rows = current.rows.filter(
    (r) => tithe || r.type !== "initial_balance",
  );
  function line(
    key: string,
    value: number,
    items?: Transaction[],
    signed = false,
  ) {
    const label = t("analytics.report." + key);
    const contents = (
      <>
        <span className="flex items-center gap-2 text-start">
          {label}
          {items?.length ? (
            <ChevronLeft className="size-4 text-primary ltr:rotate-180" />
          ) : null}
        </span>
        <Amount
          value={value}
          signed={signed}
          className="max-w-full break-words text-lg"
        />
      </>
    );
    const style =
      "flex w-full flex-wrap justify-between items-center gap-x-2 gap-y-0.5 border-b border-border/70 py-2";
    return items?.length ? (
      <button
        id={"summary-" + key}
        key={key}
        className={cn(
          style,
          "hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
        )}
        onClick={() => open({ kind: "ledger", title: label, rows: items })}
      >
        {contents}
      </button>
    ) : (
      <div key={key} className={style}>
        {contents}
      </div>
    );
  }
  return (
    <Card className="grid min-w-0 overflow-hidden rounded-2xl bg-background shadow-soft lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="relative isolate flex min-w-0 flex-col justify-between gap-4 overflow-hidden bg-primary p-5 text-primary-foreground sm:p-7">
        <div
          aria-hidden="true"
          className="absolute -end-16 -top-20 -z-10 size-60 rounded-full border-[28px] border-primary-foreground/5 ring-[24px] ring-primary-foreground/5"
        />
        <div>
          <div className="flex items-center gap-2 text-lg font-semibold">
            {tithe ? <HeartHandshake /> : <Wallet />}
            {title}
          </div>
          <Amount
            value={tithe ? Math.abs(balance) : balance}
            className="my-2 block break-words text-4xl font-bold tracking-tight sm:text-5xl xl:text-6xl"
          />
          <div className="text-sm">
            {t("analytics.report.asOf")}{" "}
            <Sensitive>
              <bdi>{asOf}</bdi>
            </Sensitive>
          </div>
        </div>
        {rows.length > 0 && (
          <div>
            <BalancePath
              key={mode + asOf}
              report={report}
              mode={mode}
              open={open}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{t("analytics.report.postingDays")}</span>
              <Button
                variant="ghost"
                className="h-10 px-1 text-inherit"
                id="summary-all"
                onClick={() =>
                  open({
                    kind: "total",
                    title: t("analytics.report.details"),
                    rows,
                  })
                }
              >
                {t("analytics.report.details")}
                <ArrowUpRight className="rtl:-scale-x-100" />
              </Button>
            </div>
          </div>
        )}
        {tithe ? (
          <div className="grid grid-cols-2 gap-3 border-t border-primary-foreground/25 pt-3">
            {(["maaser_balance", "chomesh_balance"] as const).map((k) => (
              <div className="min-w-0" key={k}>
                <div className="text-sm">{t("analytics.report." + k)}</div>
                <Amount
                  value={closing[k]}
                  className="block break-words text-xl"
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm">{t("analytics.report.netNote")}</p>
        )}
      </div>
      <div
        key={mode}
        className="flex min-w-0 flex-col justify-center px-5 py-5 sm:px-7 motion-safe:animate-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300"
      >
        <h3 className="mb-2 flex items-center gap-2 text-xl font-bold">
          <Scale className="size-5 text-primary" />
          {tithe ? t("analytics.report.bridge") : t("analytics.report.flow")}
        </h3>
        {tithe ? (
          <>
            {line("opening", opening.total_balance)}
            {ledger
              .filter(
                (l) =>
                  l.rows.length || l.key === "credited" || l.key === "base",
              )
              .map((l) => line(l.key, l.amount, l.rows, true))}
            {report.rounding !== 0 &&
              line("rounding", report.rounding, undefined, true)}
            {line("change", report.change, undefined, true)}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {(
                [
                  ["personal", personal],
                  ["exempt", exempt],
                ] as const
              ).map(
                ([key, items]) =>
                  items.length > 0 && (
                    <button
                      key={key}
                      className="min-h-9 text-start text-primary underline underline-offset-4"
                      onClick={() =>
                        open({
                          kind: "ledger",
                          title: t("analytics.report." + key),
                          rows: items,
                        })
                      }
                    >
                      {t("analytics.report." + key)} ·{" "}
                      <Amount value={total(items)} />
                    </button>
                  ),
              )}
            </div>
          </>
        ) : (
          <>
            {families.map((k) => line(k, current[k], current.by[k]))}
            <p className="mt-4 text-sm">
              {!current.by.income.length || !current.by.expenses.length
                ? t("analytics.report.incomplete")
                : t("analytics.report.coverage")}
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
