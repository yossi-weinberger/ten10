import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormattedText } from "@/components/halacha/FormattedText";
import { FlagToggleButton } from "@/components/forms/transaction-form-parts/FlagToggleButton";
import {
  BASE_TYPE_ICON,
  BASE_TYPE_LABEL,
  BASE_TYPE_SURFACE,
  BASE_TYPE_TEXT,
  BASE_TYPE_TINT_ACTIVE,
  TYPE_CHIP,
  TYPE_ICON,
  type BaseTransactionType,
} from "@/components/forms/transaction-form-parts/transaction-type-visuals";
import { accumulateTitheBalance } from "@/lib/analytics/maaser-year-summary";
import { formatCurrency } from "@/lib/utils/currency";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/types/transaction";

const T = "articles.transaction-types";

interface TypeOption {
  /** The guide's section id (the `?s=` deep link). */
  id: string;
  type: TransactionType;
  family?: BaseTransactionType;
}

/** The form's 3 buttons, each with its regular type and the type its flag makes. */
const TABS: Record<BaseTransactionType, [TypeOption, TypeOption]> = {
  income: [
    { id: "income", type: "income", family: "income" },
    { id: "exempt-income", type: "exempt-income", family: "income" },
  ],
  expense: [
    { id: "expense", type: "expense", family: "expense" },
    { id: "recognized-expense", type: "recognized-expense", family: "expense" },
  ],
  donation: [
    { id: "donation", type: "donation", family: "donation" },
    {
      id: "non-tithe-donation",
      type: "non_tithe_donation",
      family: "donation",
    },
  ],
};
/** Reading order; the Tabs get the page direction, so in RTL this shows like the form. */
const TAB_ORDER: BaseTransactionType[] = ["income", "expense", "donation"];
/** Not in the form (recorded once, from the balance card): its own tab, after the form's 3. */
const OPENING: TypeOption = { id: "initial-balance", type: "initial_balance" };
const OPTIONS = [...Object.values(TABS).flat(), OPENING];

/** Each type's effect as a percent of its amount (no chomesh), for the summary list. */
const SUMMARY = OPTIONS.map((option) => ({
  option,
  percent: Math.round(balanceChange(option.type, 100)),
}));

/** Change in the tithe balance, from the same rules the app's balance uses. */
function balanceChange(type: TransactionType, amount: number, chomesh = false) {
  return accumulateTitheBalance([
    { date: "", type, amount, is_chomesh: chomesh },
  ]).total_balance;
}

/** A month in four steps, with the balance after each one. */
const MONTH: { id: string; type: TransactionType; amount: number }[] = [
  { id: "salary", type: "income", amount: 10000 },
  { id: "equipment", type: "recognized-expense", amount: 1000 },
  { id: "groceries", type: "expense", amount: 2000 },
  { id: "donation", type: "donation", amount: 900 },
];
const MONTH_STEPS = MONTH.map((step, index) => ({
  ...step,
  balance: accumulateTitheBalance(
    MONTH.slice(0, index + 1).map(({ type, amount }) => ({
      date: "",
      type,
      amount,
    })),
  ).total_balance,
}));
const MONTH_MAX = Math.max(...MONTH_STEPS.map((step) => step.balance), 1);

interface TransactionTypesGuideProps {
  /** `?s=` section: that type starts selected. */
  focusSection?: string;
  /** Section currently highlighted by the deep link. */
  highlighted: string | null;
}

/**
 * The transaction-types guide body, laid out like the add-transaction form: the 3 type tabs
 * plus initial balance, the two choices under the chosen tab, an amount, and the change in the
 * tithe balance. Then a short summary of all 7 types and a one-month example.
 */
export function TransactionTypesGuide({
  focusSection,
  highlighted,
}: TransactionTypesGuideProps) {
  const { t, i18n } = useTranslation("guides");
  const amountId = useId();
  const [selectedId, setSelectedId] = useState(
    () => OPTIONS.find((option) => option.id === focusSection)?.id ?? "income",
  );
  const [amountText, setAmountText] = useState("1000");
  const [chomesh, setChomesh] = useState(false);
  const [opening, setOpening] = useState<"debt" | "credit">("debt");

  const selected =
    OPTIONS.find((option) => option.id === selectedId) ?? OPTIONS[0];
  const family = selected.family;
  const amount = Math.min(Math.max(Number(amountText) || 0, 0), 100_000_000);
  const isOpening = selected.type === "initial_balance";
  // Chomesh applies to income and recognized expenses (see maaser-year-summary).
  const takesChomesh =
    selected.type === "income" || selected.type === "recognized-expense";
  // Rounded to agorot, so 0.01 ₪ income shows "no change" rather than "+0".
  const change =
    Math.round(
      balanceChange(
        selected.type,
        isOpening && opening === "credit" ? -amount : amount,
        takesChomesh && chomesh,
      ) * 100,
    ) / 100;
  const money = (value: number) =>
    formatCurrency(Math.abs(value), "ILS", i18n.language);
  const number = (value: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(
      Math.abs(value),
    );
  const SelectedIcon = TYPE_ICON[selected.type];
  const OpeningIcon = TYPE_ICON.initial_balance;

  /** A big choice button under the tabs, styled like the form's flag buttons. */
  const choiceButton = (
    key: string,
    label: string,
    isSelected: boolean,
    onClick: () => void,
    section?: string,
  ) => (
    <button
      key={key}
      type="button"
      data-guide-section={section}
      aria-pressed={isSelected}
      onClick={onClick}
      className={cn(
        "min-h-14 flex-1 scroll-mt-24 rounded-xl border px-3 py-2 text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isSelected
          ? "border-primary bg-primary text-primary-foreground shadow-inner"
          : "bg-card text-card-foreground shadow-[0_3px_0_0_hsl(var(--muted-foreground)/0.2)] hover:bg-muted",
        section &&
          highlighted === section &&
          "ring-2 ring-primary ring-offset-2 ring-offset-background",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-8">
      <div
        className={cn(
          "mx-auto max-w-xl space-y-5 rounded-xl border p-4 sm:p-6",
          family ? BASE_TYPE_SURFACE[family] : "bg-card",
        )}
      >
        <Tabs
          dir={i18n.dir()}
          value={family ?? "opening"}
          onValueChange={(value) =>
            setSelectedId(
              value === "opening"
                ? OPENING.id
                : TABS[value as BaseTransactionType][0].id,
            )
          }
        >
          <TabsList className="grid h-auto w-full grid-cols-4 gap-0 rounded-lg bg-gray-200 p-1 dark:bg-gray-800">
            {TAB_ORDER.map((tab) => {
              const Icon = BASE_TYPE_ICON[tab];
              return (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className={cn(
                    "flex h-auto flex-col items-center whitespace-normal rounded-md px-1 py-2 leading-tight text-foreground md:py-3",
                    "data-[state=active]:shadow-sm",
                    BASE_TYPE_TINT_ACTIVE[tab],
                  )}
                >
                  <Icon className="mb-1 size-5" aria-hidden="true" />
                  <span className="text-xs md:text-sm">
                    {t(`${T}.sim.tab.${tab}`)}
                  </span>
                </TabsTrigger>
              );
            })}
            <TabsTrigger
              value="opening"
              data-guide-section={OPENING.id}
              className={cn(
                "flex h-auto scroll-mt-24 flex-col whitespace-normal leading-tight items-center rounded-md px-1 py-2 text-foreground data-[state=active]:shadow-sm md:py-3",
                highlighted === OPENING.id &&
                  "ring-2 ring-primary ring-offset-2 ring-offset-background",
              )}
            >
              <OpeningIcon className="mb-1 size-5" aria-hidden="true" />
              <span className="text-xs md:text-sm">
                {t(`${T}.sim.tab.opening`)}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value={family ?? "opening"} className="mt-5 space-y-5">
            <div className="flex gap-3">
              {family
                ? TABS[family].map((option) =>
                    choiceButton(
                      option.id,
                      t(`${T}.sections.${option.id}.title`),
                      option.id === selected.id,
                      () => setSelectedId(option.id),
                      option.id,
                    ),
                  )
                : (["debt", "credit"] as const).map((side) =>
                    choiceButton(
                      side,
                      t(`${T}.sim.${side}`),
                      opening === side,
                      () => setOpening(side),
                    ),
                  )}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-32 flex-1 space-y-2">
                <label htmlFor={amountId} className="text-sm font-medium">
                  {t(`${T}.sim.amount`)}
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
              {takesChomesh && (
                <FlagToggleButton
                  checked={chomesh}
                  isGolden
                  label={t(`${T}.sim.chomesh`)}
                  tooltip={t(`${T}.sim.chomeshTip`)}
                  onToggle={() => setChomesh((value) => !value)}
                  className="h-11 w-36"
                />
              )}
            </div>

            <div className="text-center">
              <p
                aria-hidden="true"
                className={cn(
                  "text-5xl font-bold tabular-nums",
                  change === 0
                    ? "text-muted-foreground"
                    : family
                      ? BASE_TYPE_TEXT[family]
                      : "text-foreground",
                )}
              >
                <bdi dir="ltr">
                  {change > 0 ? "+" : change < 0 ? "−" : ""}
                  {number(change)}
                </bdi>{" "}
                ₪
              </p>
              <p
                className="mt-2 font-medium"
                aria-live="polite"
                aria-atomic="true"
              >
                {change > 0
                  ? t(`${T}.sim.up`, { amount: money(change) })
                  : change < 0
                    ? t(`${T}.sim.down`, { amount: money(change) })
                    : t(`${T}.sim.same`)}
              </p>
              <FormattedText
                as="p"
                className="mt-1 text-xs text-muted-foreground"
              >
                {t(`${T}.sim.balanceNote`)}
              </FormattedText>
            </div>

            <div className="space-y-1.5 rounded-lg border bg-card p-4 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full",
                    TYPE_CHIP[selected.type],
                  )}
                >
                  <SelectedIcon className="size-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-base font-semibold">
                  {t(`${T}.sections.${selected.id}.title`)}
                </h2>
              </div>
              <FormattedText as="p" className="text-foreground/90">
                {t(`${T}.sections.${selected.id}.body`)}
              </FormattedText>
              <p className="leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground/80">
                  {t("article.examples")}{" "}
                </span>
                {t(`${T}.sections.${selected.id}.examples`)}
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <section aria-labelledby="guide-tt-summary" className="space-y-3">
        <h2 id="guide-tt-summary" className="text-lg font-bold">
          {t(`${T}.recap.title`)}
        </h2>
        <div className="rounded-lg border bg-card text-sm">
          <p className="border-b px-3 py-2 text-end text-xs text-muted-foreground">
            {t(`${T}.recap.effect`)}
          </p>
          <ul className="divide-y">
            {SUMMARY.map(({ option, percent }) => {
              const Icon = TYPE_ICON[option.type];
              return (
                <li
                  key={option.id}
                  className="flex items-center gap-3 px-3 py-2.5"
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full",
                      TYPE_CHIP[option.type],
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">
                      {t(`${T}.sections.${option.id}.title`)}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      · {t(`${T}.sections.${option.id}.short`)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-end font-semibold tabular-nums",
                      percent === 0
                        ? "font-normal text-muted-foreground"
                        : option.family
                          ? BASE_TYPE_LABEL[option.family]
                          : "text-foreground",
                    )}
                  >
                    {percent === 0 ? (
                      t(`${T}.recap.none`)
                    ) : (
                      <>
                        <bdi dir="ltr">
                          {option.type === "initial_balance"
                            ? "±"
                            : percent > 0
                              ? "+"
                              : "−"}
                          {Math.abs(percent)}%
                        </bdi>{" "}
                        {t(`${T}.recap.ofAmount`)}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section
        aria-labelledby="guide-tt-month"
        className="space-y-3 text-start"
      >
        <h2 id="guide-tt-month" className="text-lg font-bold">
          {t(`${T}.month.title`)}
        </h2>
        <ol className="space-y-2">
          {MONTH_STEPS.map((step, index) => {
            const Icon = TYPE_ICON[step.type];
            return (
              <li
                key={step.id}
                className="rounded-lg border bg-card p-3 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 text-center font-semibold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full",
                      TYPE_CHIP[step.type],
                    )}
                  >
                    <Icon className="size-3" aria-hidden="true" />
                  </span>
                  <span className="flex-1 font-medium">
                    {t(`${T}.month.steps.${step.id}`)}
                  </span>
                  <span className="tabular-nums">{money(step.amount)}</span>
                </div>
                <div className="mt-2 flex items-center gap-3 ps-6">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(step.balance / MONTH_MAX) * 100}%` }}
                    />
                  </div>
                  <span className="w-40 shrink-0 text-end text-muted-foreground">
                    {t(`${T}.month.balance`)}:{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                      {money(step.balance)}
                    </span>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        <FormattedText as="p" className="text-sm font-medium">
          {t(`${T}.month.end`)}
        </FormattedText>
      </section>
    </div>
  );
}
