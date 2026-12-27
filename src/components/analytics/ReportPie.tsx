import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { pieSlices, slicePath } from "@/lib/analytics/visuals";
import type { grouped } from "@/lib/analytics/report";
import { useReportLabels } from "@/hooks/useReportLabels";
import { cn } from "@/lib/utils";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { Amount, type OpenDetail } from "./report-ui";

export function ReportPie({
  groups,
  sum,
  name,
  open,
}: {
  groups: ReturnType<typeof grouped>;
  sum: number;
  name: (key: string) => string;
  open: OpenDetail;
}) {
  const { t, fmt } = useReportLabels();
  const [active, set] = useState<number>();
  const reduced = useReducedMotion();
  const slices = pieSlices(groups, sum);
  const current = active === undefined ? undefined : slices[active];
  const caption = (slice: (typeof slices)[number]) =>
    slice.other
      ? t("analytics.report.rest", { n: slice.other })
      : name(slice.key);
  const show = (slice: (typeof slices)[number]) =>
    open({
      title: caption(slice),
      rows: slice.rows,
      prior: slice.prior,
      kind: "category",
    });
  return (
    <div
      {...PH_SENSITIVE_PROPS}
      className={cn(
        PH_SENSITIVE_PROPS.className,
        "mt-4 grid items-center gap-4 sm:grid-cols-[minmax(10rem,0.9fr)_minmax(0,1.2fr)]",
      )}
      onMouseLeave={() => set(undefined)}
    >
      <div className="relative mx-auto w-full max-w-56" dir="ltr">
        <svg viewBox="0 0 200 200" className="block w-full" aria-hidden="true">
          {slices.map((slice, i) => (
            <motion.path
              key={i}
              d={slicePath(slice.start, slice.end)}
              fill={slice.color}
              className="cursor-pointer stroke-background"
              strokeWidth={Math.min(2, (slice.end - slice.start) * 90)}
              initial={reduced ? false : { scale: 0.9, opacity: 0.5 }}
              animate={{
                scale: active === i ? 1.035 : 1,
                opacity: current && active !== i ? 0.58 : 1,
              }}
              transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
              style={{
                transformOrigin: "100px 100px",
                transformBox: "view-box",
              }}
              onMouseEnter={() => set(i)}
              onMouseLeave={() => set(undefined)}
              onClick={() => show(slice)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 m-auto flex w-3/5 flex-col items-center justify-center text-center">
          <span className="max-w-full truncate text-sm" dir="auto">
            {current ? caption(current) : t("analytics.report.total")}
          </span>
          <bdi className="max-w-full break-words text-xl font-bold tabular-nums">
            {current
              ? ((100 * current.amount) / sum).toFixed(1) + "%"
              : fmt(sum)}
          </bdi>
          {current && (
            <Amount
              value={current.amount}
              className="max-w-full break-words text-sm"
            />
          )}
        </div>
      </div>
      <div className="min-w-0">
        {slices.map((slice, i) => (
          <button
            key={i}
            type="button"
            onClick={() => show(slice)}
            onFocus={() => set(i)}
            onBlur={() => set(undefined)}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(undefined)}
            className={cn(
              "flex min-h-11 w-full items-center gap-2 rounded-md px-1 py-1 text-start text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
              active === i && "bg-muted",
            )}
          >
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: slice.color }}
            />
            <span className="min-w-0 flex-1 break-words">
              <bdi className="font-semibold">{caption(slice)}</bdi>
              <Amount
                className="block text-xs text-foreground/75"
                value={slice.amount}
              />
            </span>
            <bdi dir="ltr" className="tabular-nums">
              {((100 * slice.amount) / sum).toFixed(1)}%
            </bdi>
          </button>
        ))}
      </div>
    </div>
  );
}
