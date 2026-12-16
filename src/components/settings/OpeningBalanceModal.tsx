import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { handleTransactionSubmit } from "@/lib/data-layer/transactionForm.service";
import {
  updateTransaction,
  TransactionUpdatePayload,
} from "@/lib/data-layer/transactions.service";
import { useDonationStore } from "@/lib/store";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import { useMediaQuery } from "@/hooks/use-media-query";
import { GuideHelpButton } from "@/components/guides/GuideHelpButton";
import { Transaction } from "@/types/transaction";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, CurrencyCode, normalizeCurrencyCode } from "@/lib/currencies";
import { Form } from "@/components/ui/form";
import { useForm, UseFormReturn, type Resolver } from "react-hook-form";
import type { TransactionFormValues } from "@/lib/schemas";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { CurrencyConversionSection } from "@/components/forms/transaction-form-parts/CurrencyConversionSection";
import { OpeningBalanceHomeStyleStatCard } from "@/components/settings/OpeningBalanceHomeStyleStatCard";
import { ToggleChoiceCard } from "@/components/ui/toggle-choice-card";
import { getCurrentLocalDate } from "@/lib/utils/local-date";
import { applyConversion } from "../../../supabase/functions/_shared/transaction-domain/currency-rules.ts";
import { BrandInlineSpinner } from "@/components/brand/BrandInlineSpinner";

// Derive currency codes tuple from CURRENCIES for type-safe Zod enum
const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

/** Matches two ToggleChoiceCard columns: min-w/max-w 180px + gap-3 (same as pot/debt radio rows). */
const OPENING_BALANCE_TOGGLE_ROW_MAX_CLASS =
  "mx-auto w-full max-w-[calc(180px+0.75rem+180px)]";

/** Outer wrapper only — `relative` must wrap just the control so `top-full` sits under the input, not under padded box. */
const FIELD_MESSAGE_OUTER_CLASS = "pb-5";

interface OpeningBalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: Transaction | null;
  onUpdate?: (id: string, updates: Partial<Transaction>) => Promise<void>;
}

export function OpeningBalanceModal({
  isOpen,
  onClose,
  initialData,
  onUpdate,
}: OpeningBalanceModalProps) {
  const { t } = useTranslation("settings");
  const { t: tCommon } = useTranslation("common");
  const { t: tTransactions } = useTranslation("transactions");
  /** Loaded eagerly so `modal.editTitle` resolves when opened from the transactions table. */
  const { t: tDataTables } = useTranslation("data-tables");
  const { settings } = useDonationStore();
  /** Match Zustand language — portal/dialog subtrees must not rely on html dir alone (see llm-instructions ui guidelines). */
  const layoutDir = settings.language === "he" ? "rtl" : "ltr";
  const trackChomeshSeparately = settings.trackChomeshSeparately;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resolvedTransaction, setResolvedTransaction] =
    useState<Transaction | null>(null);

  const isDesktopQuery = useMediaQuery("(min-width: 768px) and ((pointer: fine) or (min-height: 501px))");
  const [useDesktop, setUseDesktop] = useState(isDesktopQuery);

  /** Stable primitive for effect deps (avoids reference churn and keeps dependency array length fixed). */
  const initialDataSyncKey = initialData
    ? `${initialData.id}:${initialData.updated_at}:${String(initialData.is_chomesh)}`
    : "";

  type OpeningBalanceFormValues = {
    amount: number | undefined;
    balanceType: "debt" | "credit";
    balancePot: "maaser" | "chomesh";
    currency: CurrencyCode;
    conversion_rate?: number;
    conversion_date?: string;
    rate_source?: "auto" | "manual";
  };

  const formSchema = z.object({
    amount: z
      .union([z.number(), z.undefined()])
      .superRefine((val, ctx) => {
        if (val === undefined || typeof val !== "number" || Number.isNaN(val)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: tTransactions("transactionForm.validation.amount.number"),
          });
          return;
        }
        if (val <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: tTransactions("transactionForm.validation.amount.positive"),
          });
        }
      }),
    balanceType: z.enum(["debt", "credit"]),
    balancePot: z.enum(["maaser", "chomesh"]),
    currency: z.enum(CURRENCY_CODES),
    conversion_rate: z.number().optional(),
    conversion_date: z.string().optional(),
    rate_source: z.enum(["auto", "manual"]).optional(),
  });

  const form = useForm<OpeningBalanceFormValues>({
    resolver: zodResolver(formSchema) as Resolver<OpeningBalanceFormValues>,
    defaultValues: {
      amount: initialData ? Math.abs(initialData.amount) : undefined,
      balanceType: initialData
        ? initialData.amount >= 0
          ? "debt"
          : "credit"
        : "debt",
      balancePot: initialData?.is_chomesh ? "chomesh" : "maaser",
      currency: normalizeCurrencyCode(settings.defaultCurrency),
    },
  });

  const balancePot = form.watch("balancePot");
  const isChomeshPot = balancePot === "chomesh";
  /** When split tracking is off, only the maaser pot is used for new entries / settings flow. */
  const potIsChomeshForFetch = trackChomeshSeparately && isChomeshPot;

  const applyTransactionToForm = useCallback(
    (row: Transaction) => {
      const displayCurrency = normalizeCurrencyCode(
        row.original_currency || row.currency
      );
      const displayAmount = Math.abs(row.original_amount ?? row.amount);
      form.reset({
        amount: displayAmount,
        balanceType: row.amount >= 0 ? "debt" : "credit",
        balancePot: row.is_chomesh ? "chomesh" : "maaser",
        currency: displayCurrency,
        conversion_rate: row.conversion_rate ?? undefined,
        conversion_date: row.conversion_date ?? undefined,
        rate_source: row.rate_source ?? undefined,
      });
    },
    [form]
  );

  const resetEmptyForPot = useCallback(
    (isChomesh: boolean) => {
      form.reset({
        amount: undefined,
        balanceType: "debt",
        balancePot: isChomesh ? "chomesh" : "maaser",
        currency: normalizeCurrencyCode(settings.defaultCurrency),
        conversion_rate: undefined,
        conversion_date: undefined,
        rate_source: undefined,
      });
    },
    [form, settings.defaultCurrency]
  );

  // Close: clear so the next open does not flash previous values
  useEffect(() => {
    if (!isOpen) {
      setResolvedTransaction(null);
      resetEmptyForPot(false);
    }
  }, [isOpen, resetEmptyForPot]);

  // Edit from table: always bind to this row only. Do not fetch another pot's row when the user switches maaser/chomesh.
  useEffect(() => {
    if (!isOpen || !initialData) return;
    setResolvedTransaction(initialData);
    applyTransactionToForm(initialData);
  }, [isOpen, initialDataSyncKey, initialData, applyTransactionToForm]);

  // Create (settings / dashboard +): empty form; reset when pot changes
  useEffect(() => {
    if (!isOpen || initialData) return;
    setResolvedTransaction(null);
    resetEmptyForPot(potIsChomeshForFetch);
  }, [
    isOpen,
    initialData,
    initialDataSyncKey,
    potIsChomeshForFetch,
    resetEmptyForPot,
  ]);

  // Lock the variant (Drawer/Dialog) when the modal is open
  useEffect(() => {
    if (!isOpen) setUseDesktop(isDesktopQuery);
  }, [isDesktopQuery, isOpen]);

  const handleSubmit = async (values: OpeningBalanceFormValues) => {
    setIsSubmitting(true);
    try {
      const amount = values.amount;
      if (amount === undefined) {
        return;
      }

      const isChomesh = trackChomeshSeparately
        ? values.balancePot === "chomesh"
        : !!resolvedTransaction?.is_chomesh;

      let finalAmount = values.balanceType === "debt" ? amount : -amount;
      const transactionPayload: Partial<Transaction> = {
        amount: finalAmount,
        currency: values.currency,
        original_amount: null,
        original_currency: null,
        conversion_rate: null,
        conversion_date: null,
        rate_source: null,
        is_chomesh: isChomesh,
      };

      if (
        values.currency !== normalizeCurrencyCode(settings.defaultCurrency) &&
        values.conversion_rate
      ) {
        const conversionRate = values.conversion_rate;
        const originalSignedAmount =
          values.balanceType === "debt" ? amount : -amount;
        const converted = applyConversion({
          originalAmount: amount,
          originalCurrency: values.currency,
          defaultCurrency: normalizeCurrencyCode(settings.defaultCurrency),
          rate: conversionRate,
          conversionDate: values.conversion_date || getCurrentLocalDate(),
          rateSource: values.rate_source,
        });
        const convertedMagnitude = converted.amount;
        finalAmount = values.balanceType === "debt" ? convertedMagnitude : -convertedMagnitude;

        transactionPayload.amount = finalAmount;
        transactionPayload.currency = normalizeCurrencyCode(
          settings.defaultCurrency
        );
        transactionPayload.original_amount = originalSignedAmount;
        transactionPayload.original_currency = values.currency;
        transactionPayload.conversion_rate = converted.conversion_rate;
        transactionPayload.conversion_date =
          values.conversion_date || getCurrentLocalDate();
        transactionPayload.rate_source = values.rate_source;
      }

      // Table edit: always the row that was opened (`initialData`), even if the user moved the amount to another pot.
      const rowBeingUpdated = initialData ?? resolvedTransaction;
      if (rowBeingUpdated) {
        if (onUpdate) {
          await onUpdate(rowBeingUpdated.id, transactionPayload);
        } else {
          await updateTransaction(
            rowBeingUpdated.id,
            transactionPayload as TransactionUpdatePayload
          );
        }
        toast.success(tCommon("toast.settings.saveSuccess"));
        onClose();
        return;
      }

      // Opening balance uses a slim payload shape; TransactionFormValues is wider
      await handleTransactionSubmit({
        type: "initial_balance",
        date: getCurrentLocalDate(),
        description: t("balanceManagement.openingBalanceButton"),
        category: "",
        is_chomesh: isChomesh,
        recipient: "",
        isExempt: false,
        isRecognized: false,
        isFromPersonalFunds: false,
        is_recurring: false,
        ...transactionPayload,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- narrow opening-balance payload vs full form type
      } as any);

      toast.success(tCommon("toast.settings.saveSuccess"));
      onClose();
    } catch (error) {
      logger.error("Failed to set opening balance:", error);
      toast.error(tCommon("toast.settings.saveError"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formContent = (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="grid gap-4 py-2"
        dir={layoutDir}
      >
        <OpeningBalanceHomeStyleStatCard />

        <div className="rounded-lg border bg-card p-4 shadow-sm space-y-3">
          {trackChomeshSeparately && (
            <FormField
              control={form.control}
              name="balancePot"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>{t("balanceManagement.potLabel")}</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      dir={layoutDir}
                      className="flex flex-row flex-wrap justify-center gap-3"
                    >
                      <div className="flex min-h-0 min-w-[100px] max-w-[180px] flex-1 basis-0">
                        <RadioGroupItem
                          value="maaser"
                          id="ob-maaser"
                          className="peer sr-only"
                        />
                        <Label htmlFor="ob-maaser" className="block w-full cursor-pointer">
                          <ToggleChoiceCard
                            selected={field.value === "maaser"}
                            variant="primary"
                          >
                            {t("balanceManagement.potMaaser")}
                          </ToggleChoiceCard>
                        </Label>
                      </div>
                      <div className="flex min-h-0 min-w-[100px] max-w-[180px] flex-1 basis-0">
                        <RadioGroupItem
                          value="chomesh"
                          id="ob-chomesh"
                          className="peer sr-only"
                        />
                        <Label htmlFor="ob-chomesh" className="block w-full cursor-pointer">
                          <ToggleChoiceCard
                            selected={field.value === "chomesh"}
                            variant="golden"
                            showGoldenBubbles={false}
                          >
                            {t("balanceManagement.potChomesh")}
                          </ToggleChoiceCard>
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <div className={`${OPENING_BALANCE_TOGGLE_ROW_MAX_CLASS} space-y-3`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-2">
              <div className="min-w-0 flex-1">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("balanceManagement.amountLabel")}</FormLabel>
                      <div className={FIELD_MESSAGE_OUTER_CLASS}>
                        <div className="relative">
                          <FormControl>
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              name={field.name}
                              ref={field.ref}
                              onBlur={field.onBlur}
                              value={
                                field.value === undefined || field.value === null
                                  ? ""
                                  : field.value
                              }
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === "" || raw === "-") {
                                  field.onChange(undefined);
                                  return;
                                }
                                const n = parseFloat(raw);
                                field.onChange(Number.isFinite(n) ? n : undefined);
                              }}
                              className="text-start"
                            />
                          </FormControl>
                          <div className="absolute start-0 top-full mt-1 w-full">
                            <FormMessage />
                          </div>
                        </div>
                      </div>
                    </FormItem>
                  )}
                />
              </div>
              <div className="w-full shrink-0 sm:w-[7.5rem]">
                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <div className="h-6 max-sm:hidden" aria-hidden="true" />
                      <div className={FIELD_MESSAGE_OUTER_CLASS}>
                        <div className="relative">
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                            value={field.value}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Currency" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {CURRENCIES.map((currency) => (
                                <SelectItem key={currency.code} value={currency.code}>
                                  {currency.code}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="absolute start-0 top-full mt-1 w-full">
                            <FormMessage />
                          </div>
                        </div>
                      </div>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <CurrencyConversionSection
              form={form as unknown as UseFormReturn<TransactionFormValues>}
              selectedCurrency={form.watch("currency")}
              amount={form.watch("amount")}
              className="mt-0"
            />
          </div>

          <FormField
            control={form.control}
            name="balanceType"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <FormControl>
                  <RadioGroup
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    value={field.value}
                    dir={layoutDir}
                    className="flex flex-row flex-wrap justify-center gap-3"
                  >
                    <div className="flex min-h-0 min-w-[100px] max-w-[180px] flex-1 basis-0">
                      <RadioGroupItem
                        value="debt"
                        id="debt"
                        className="peer sr-only"
                      />
                      <Label htmlFor="debt" className="block w-full cursor-pointer">
                        <ToggleChoiceCard
                          selected={field.value === "debt"}
                          variant="danger"
                        >
                          <span className="text-base font-bold">{t("balanceManagement.debtLabel")}</span>
                        </ToggleChoiceCard>
                      </Label>
                    </div>
                    <div className="flex min-h-0 min-w-[100px] max-w-[180px] flex-1 basis-0">
                      <RadioGroupItem
                        value="credit"
                        id="credit"
                        className="peer sr-only"
                      />
                      <Label htmlFor="credit" className="block w-full cursor-pointer">
                        <ToggleChoiceCard
                          selected={field.value === "credit"}
                          variant="success"
                        >
                          <span className="text-base font-bold">{t("balanceManagement.creditLabel")}</span>
                        </ToggleChoiceCard>
                      </Label>
                    </div>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </form>
    </Form>
  );

  const footerContent = (
    <div className="grid grid-cols-2 gap-3 w-full">
      <Button onClick={form.handleSubmit(handleSubmit)} disabled={isSubmitting} type="submit" className="h-11 w-full">
        {isSubmitting && <BrandInlineSpinner tone="current" />}
        {isSubmitting ? t("balanceManagement.saveButton") + "..." : t("balanceManagement.saveButton")}
      </Button>
      <Button variant="outline" onClick={onClose} type="button" className="h-11 w-full">
        {t("balanceManagement.cancelButton")}
      </Button>
    </div>
  );

  /** "Edit transaction" chrome only when opening this modal from a table row (explicit `initialData`). */
  const isEditFromTransactionsTable = initialData != null;
  const modalTitle = isEditFromTransactionsTable
    ? tDataTables("modal.editTitle")
    : t("balanceManagement.modalTitle");
  const guideButton = (
    <GuideHelpButton
      target={{ slug: "getting-started", section: "opening-balance" }}
      field="opening_balance"
      labelKey="openingBalance"
      className="-ms-2 w-fit"
    />
  );

  if (useDesktop) {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          className="sm:max-w-lg max-md:max-h-[calc(100dvh-16px)] max-md:flex max-md:flex-col"
          dir={layoutDir}
          style={{ direction: layoutDir }}
        >
          <div
            className="flex flex-col gap-4 max-md:flex-1 max-md:min-h-0 max-md:overflow-hidden"
            dir={layoutDir}
            style={{ direction: layoutDir }}
          >
            <DialogHeader className="pe-10 max-md:shrink-0">
              <DialogTitle>{modalTitle}</DialogTitle>
              <DialogDescription>
                {t("balanceManagement.modalDescription")}
              </DialogDescription>
              {guideButton}
            </DialogHeader>

            <div className="max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto">
              {formContent}
            </div>

            <DialogFooter className="max-md:shrink-0">{footerContent}</DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent dir={layoutDir} style={{ direction: layoutDir }}>
        <DrawerHeader className="text-start">
          <DrawerTitle>{modalTitle}</DrawerTitle>
          <DrawerDescription>
            {t("balanceManagement.modalDescription")}
          </DrawerDescription>
          {guideButton}
        </DrawerHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4">{formContent}</div>

        <DrawerFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">{footerContent}</DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
