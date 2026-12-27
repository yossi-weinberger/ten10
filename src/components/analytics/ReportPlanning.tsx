import { useCallback, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useReportLabels } from "@/hooks/useReportLabels";
import {
  useReportRequest,
  type AnalyticsState,
} from "@/hooks/useAnalyticsReport";
import { fetchReportRows } from "@/lib/data-layer/report.service";
import {
  closedMonths,
  spendingHistory,
  instalment,
} from "@/lib/analytics/report";
import { Amount, Sensitive, type OpenDetail } from "./report-ui";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";

export function SpendingHistory({
  state,
  open,
}: {
  state: AnalyticsState;
  open: OpenDetail;
}) {
  const { t, date } = useReportLabels();
  const { today, calendar, currency, id } = state;
  const months = useMemo(
    () => closedMonths(today, calendar),
    [today, calendar],
  );
  const load = useCallback(
    () => (signal: AbortSignal) =>
      fetchReportRows(
        { startDate: months[2].startDate, endDate: months[0].endDate },
        id,
        signal,
      ),
    [id, months],
  );
  const { value, failed, retry } = useReportRequest(load, currency);
  const history = value ? spendingHistory(months, value) : null;
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <h3 className="text-xl font-bold">{t("analytics.report.history")}</h3>
      {failed ? (
        <Button onClick={retry}>{t("analytics.report.retry")}</Button>
      ) : value?.some((r) => r.currency !== currency) ? (
        <p>{t("analytics.report.mixed")}</p>
      ) : !history ? (
        <p role="status">{t("analytics.loading")}</p>
      ) : (
        <>
          <p className="my-3 text-sm">
            {history.median == null ? (
              t("analytics.report.sparse")
            ) : (
              <>
                {t("analytics.report.median")}{" "}
                <Amount className="text-xl" value={history.median} />
              </>
            )}
          </p>
          {history.periods.map(({ range, rows, amount }) => (
            <button
              key={range.startDate}
              className="flex w-full flex-wrap items-center justify-between gap-2 border-t py-3 text-start text-sm enabled:hover:text-primary"
              disabled={!rows.length}
              onClick={() =>
                open({
                  title: date(range.startDate) + " – " + date(range.endDate),
                  rows,
                  kind: "total",
                })
              }
            >
              <Sensitive>
                {date(range.startDate)} – {date(range.endDate)}
              </Sensitive>
              {rows.length ? (
                <Amount value={amount} />
              ) : (
                t("analytics.report.none")
              )}
            </button>
          ))}
        </>
      )}
    </Card>
  );
}
export function GoalCalculator() {
  const { t, currency } = useReportLabels();
  const [draft, set] = useState({ target: "", allocated: "", payments: "12" });
  const amount = instalment(
    Number(draft.target),
    Number(draft.allocated),
    Number(draft.payments),
  );
  return (
    <Card className="min-w-0 rounded-2xl bg-background p-4 sm:p-6">
      <h3 className="text-xl font-bold">{t("analytics.report.goal")}</h3>
      <p className="mt-2 text-sm">{t("analytics.report.goalNote")}</p>
      <div className="my-4 flex flex-wrap gap-2">
        {(["target", "allocated", "payments"] as const).map((k) => (
          <label className="min-w-24 flex-1 text-sm" key={k}>
            {t("analytics.report." + k)} {k !== "payments" && currency}
            <Input
              {...PH_SENSITIVE_PROPS}
              dir="ltr"
              type="number"
              min={k === "payments" ? 1 : 0}
              step={k === "payments" ? 1 : 0.01}
              placeholder="0"
              value={draft[k]}
              onChange={(e) => set({ ...draft, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <p aria-live="polite">
        {amount === null ? (
          t("analytics.report.enterGoal")
        ) : (
          <>
            {t("analytics.report.perDeposit")}{" "}
            <Amount value={amount} className="text-2xl text-primary" />
          </>
        )}
      </p>
    </Card>
  );
}
