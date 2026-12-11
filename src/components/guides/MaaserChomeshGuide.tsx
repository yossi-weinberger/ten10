import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { FlagToggleButton } from "@/components/forms/transaction-form-parts/FlagToggleButton";
import {
  BASE_TYPE_SURFACE,
  BASE_TYPE_TEXT,
} from "@/components/forms/transaction-form-parts/transaction-type-visuals";
import { accumulateTitheBalance } from "@/lib/analytics/maaser-year-summary";
import { formatCurrency } from "@/lib/utils/currency";
import { cn } from "@/lib/utils";

const T = "articles.maaser-vs-chomesh.sim";

/**
 * The maaser-vs-chomesh calculator: an income amount and the form's golden chomesh toggle,
 * then the balance change split into maaser and chomesh (same rules as the app's balance).
 */
export function MaaserChomeshGuide() {
  const { t, i18n } = useTranslation("guides");
  const amountId = useId();
  const [amountText, setAmountText] = useState("1000");
  const [chomesh, setChomesh] = useState(true);

  const amount = Math.min(Math.max(Number(amountText) || 0, 0), 100_000_000);
  const { maaser_balance, chomesh_balance, total_balance } =
    accumulateTitheBalance([
      { date: "", type: "income", amount, is_chomesh: chomesh },
    ]);
  const money = (value: number) => formatCurrency(value, "ILS", i18n.language);
  const number = (value: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
      value,
    );

  return (
    <div
      className={cn(
        "mx-auto max-w-xl space-y-5 rounded-xl border p-4 sm:p-6",
        BASE_TYPE_SURFACE.income,
      )}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-32 flex-1 space-y-2">
          <label htmlFor={amountId} className="text-sm font-medium">
            {t(`${T}.amount`)}
          </label>
          <div className="relative">
            <Input
              id={amountId}
              type="number"
              inputMode="decimal"
              min={0}
              max={100_000_000}
              step="0.01"
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              className="h-11 bg-background pe-8 text-base tabular-nums"
            />
            <span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-muted-foreground">
              ₪
            </span>
          </div>
        </div>
        <FlagToggleButton
          checked={chomesh}
          isGolden
          label={t(`${T}.chomesh`)}
          tooltip={t(`${T}.chomeshTip`)}
          onToggle={() => setChomesh((value) => !value)}
          className="h-11 w-36"
        />
      </div>

      <div className="text-center">
        <p
          aria-hidden="true"
          className={cn(
            "text-5xl font-bold tabular-nums",
            total_balance === 0
              ? "text-muted-foreground"
              : BASE_TYPE_TEXT.income,
          )}
        >
          <bdi dir="ltr">
            {total_balance > 0 ? "+" : ""}
            {number(total_balance)}
          </bdi>{" "}
          ₪
        </p>
        <p className="mt-2 font-medium" aria-live="polite" aria-atomic="true">
          {total_balance > 0
            ? t(`${T}.up`, { amount: money(total_balance) })
            : t(`${T}.same`)}
        </p>
      </div>

      {/* Two equal halves: the 10% maaser, and the extra 10% chomesh (empty when off). */}
      <div className="space-y-2 text-sm">
        <div className="flex h-3 gap-1 overflow-hidden rounded-full">
          <div className="flex-1 rounded-full bg-primary" />
          <div
            className={cn(
              "flex-1 rounded-full",
              chomesh ? "bg-golden-static" : "bg-muted",
            )}
          />
        </div>
        <div className="flex justify-between gap-3">
          <span>
            {t(`${T}.maaser`)}:{" "}
            <span className="font-semibold tabular-nums">
              {money(maaser_balance)}
            </span>
          </span>
          <span className={cn(!chomesh && "text-muted-foreground")}>
            {t(`${T}.extra`)}:{" "}
            <span className="font-semibold tabular-nums">
              {money(chomesh_balance)}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
