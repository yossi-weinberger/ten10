import { RecurringTransaction, Transaction } from "@/types/transaction";
import { ExchangeRateService } from "./exchange-rate.service";
import { CurrencyCode } from "@/lib/currencies";
import { invokeTauri } from "@/lib/tauri-invoke";
import { useDonationStore } from "@/lib/store";
import { logger } from "@/lib/logger";
import { nanoid } from "nanoid";

import { getPlatform } from "@/lib/platformManager";
import {
  advanceRecurringDate,
  getCalendarAdapter,
} from "@/lib/calendar";
import { getCurrentLocalDate } from "@/lib/utils/local-date";
import { applyConversion } from "../../../supabase/functions/_shared/transaction-domain/currency-rules.ts";
import { normalizePaymentMethodValue } from "../../../supabase/functions/_shared/transaction-domain/payment-method-keys.ts";

/**
 * Advances the due date based on frequency
 */
function advanceDueDate(
  currentDate: string,
  recurring: RecurringTransaction,
): string {
  const calendarType = recurring.calendar_type ?? "gregorian";
  return advanceRecurringDate(currentDate, {
    calendarType,
    frequency: recurring.frequency,
    dayOfMonth:
      recurring.day_of_month ??
      getCalendarAdapter(calendarType).fromIsoDate(currentDate).day,
    anchorMonthCode: recurring.anchor_month_code,
    yearlyNormalization: "constrain",
  });
}

export const RecurringTransactionsService = {
  async processDueTransactions() {
    if (getPlatform() !== "desktop") {
      return;
    }

    try {
      logger.log(
        "RecurringTransactionsService: Checking for due transactions..."
      );

      const dueTransactions = await invokeTauri<RecurringTransaction[]>(
        "get_due_recurring_transactions_handler"
      );

      if (!dueTransactions || dueTransactions.length === 0) {
        logger.log(
          "RecurringTransactionsService: No due recurring transactions."
        );
        return;
      }

      logger.log(
        `RecurringTransactionsService: Found ${dueTransactions.length} due recurring definitions.`
      );

      // Ensure default currency is available
      const defaultCurrency =
        useDonationStore.getState().settings.defaultCurrency;
      if (!defaultCurrency) {
        logger.error(
          "RecurringTransactionsService: Default currency not set in store. Aborting."
        );
        return;
      }

      const today = getCurrentLocalDate();

      for (const rec of dueTransactions) {
        try {
          // Use explicit parsing to avoid UTC vs Local timezone shifts
          let currentDueDate = rec.next_due_date;

          let executionCount = rec.execution_count;
          let currentStatus = rec.status;
          let expectedUpdatedAt = rec.updated_at;

          // Loop until the next due date is in the future
          while (currentDueDate <= today && currentStatus === "active") {
            const currentDueDateStr = currentDueDate;

            logger.log(
              `RecurringTransactionsService: Processing ${rec.id} for date ${currentDueDateStr}`
            );

            // 1. Prepare Transaction Data
            let finalAmount = rec.amount;
            let finalCurrency = defaultCurrency;
            let originalAmount: number | null = null;
            let originalCurrency: CurrencyCode | null = null;
            let conversionRate: number | null = null;
            let conversionDate: string | null = null;
            let rateSource: "auto" | "manual" | null = null;
            let skipMissingRate = false;

            // Check if the recurring transaction has stored conversion details
            if (
              rec.original_amount &&
              rec.original_currency &&
              rec.conversion_rate
            ) {
              // Has stored conversion from creation time

              if (rec.rate_source === "manual") {
                // MANUAL RATE: Always use the stored rate - user explicitly set it
                logger.log(
                  `RecurringTransactionsService: Using MANUAL rate for ${rec.id}`
                );
                finalAmount = rec.amount;
                finalCurrency = rec.currency;
                originalAmount = rec.original_amount;
                originalCurrency = rec.original_currency;
                conversionRate = rec.conversion_rate;
                conversionDate = rec.conversion_date || null;
                rateSource = "manual";
              } else {
                // AUTO RATE: Try to get fresh rate, fallback to stored rate
                const freshRate = await ExchangeRateService.fetchExchangeRate(
                  rec.original_currency,
                  defaultCurrency
                );

                if (freshRate) {
                  // Got fresh rate - use it
                  finalAmount = applyConversion({
                    originalAmount: rec.original_amount,
                    originalCurrency: rec.original_currency,
                    defaultCurrency,
                    rate: freshRate,
                    conversionDate: getCurrentLocalDate(),
                    rateSource: "auto",
                  }).amount;
                  finalCurrency = defaultCurrency;
                  originalAmount = rec.original_amount;
                  originalCurrency = rec.original_currency;
                  conversionRate = freshRate;
                  conversionDate = getCurrentLocalDate();
                  rateSource = "auto";
                  logger.log(
                    `RecurringTransactionsService: Using FRESH rate for ${rec.id}: ${rec.original_amount} ${rec.original_currency} -> ${finalAmount} ${defaultCurrency} (Rate: ${freshRate})`
                  );
                } else {
                  // No fresh rate - fallback to stored rate from creation
                  logger.warn(
                    `RecurringTransactionsService: No fresh rate available, using STORED rate for ${rec.id}`
                  );
                  finalAmount = rec.amount;
                  finalCurrency = rec.currency;
                  originalAmount = rec.original_amount;
                  originalCurrency = rec.original_currency;
                  conversionRate = rec.conversion_rate;
                  conversionDate = rec.conversion_date || null;
                  rateSource = "auto";
                }
              }
            } else if (rec.currency !== defaultCurrency) {
              // Legacy: no stored conversion details, try to fetch rate
              const rate = await ExchangeRateService.fetchExchangeRate(
                rec.currency,
                defaultCurrency
              );

              if (rate) {
                finalAmount = applyConversion({
                  originalAmount: rec.amount,
                  originalCurrency: rec.currency,
                  defaultCurrency,
                  rate,
                  conversionDate: getCurrentLocalDate(),
                  rateSource: "auto",
                }).amount;
                originalAmount = rec.amount;
                originalCurrency = rec.currency;
                conversionRate = rate;
                conversionDate = getCurrentLocalDate();
                rateSource = "auto";
                logger.log(
                  `RecurringTransactionsService: Legacy conversion ${rec.amount} ${rec.currency} -> ${finalAmount} ${defaultCurrency}`
                );
              } else {
                // Legacy without rate - this shouldn't happen with new transactions
                logger.error(
                  `RecurringTransactionsService: Legacy transaction ${rec.id} with no rate available - cannot convert!`
                );
                // Preserve the legacy skip, but guard its progress like any other occurrence.
                skipMissingRate = true;
              }
            } else {
              // Same currency - no conversion needed
              finalCurrency = defaultCurrency;
            }

            const occurrenceNumber = executionCount + 1;
            const nextDueDate = advanceDueDate(currentDueDateStr, rec);
            let nextStatus: RecurringTransaction["status"] = currentStatus;
            if (
              rec.total_occurrences &&
              occurrenceNumber >= rec.total_occurrences
            ) {
              nextStatus = "completed";
            }

            const newTransaction: Transaction | null = skipMissingRate ? null : {
              id: nanoid(),
              user_id: rec.user_id || null,
              date: currentDueDateStr, // Use the manually formatted local date string
              amount: finalAmount,
              currency: finalCurrency,
              description: rec.description || null,
              type: rec.type,
              category: rec.category || null,
              is_chomesh: rec.is_chomesh || null,
              recipient: rec.recipient || null,
              payment_method: normalizePaymentMethodValue(rec.payment_method),
              source_recurring_id: rec.id,
              execution_count: occurrenceNumber,
              occurrence_number: occurrenceNumber,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              original_amount: originalAmount,
              original_currency: originalCurrency,
              conversion_rate: conversionRate,
              conversion_date: conversionDate,
              rate_source: rateSource,
            };

            const updatedAt = await invokeTauri<string | null>(
              "save_recurring_occurrence_handler",
              {
                occurrence: {
                  id: rec.id,
                  expected_updated_at: expectedUpdatedAt,
                  due_date: currentDueDateStr,
                  occurrence_number: occurrenceNumber,
                  next_due_date: nextDueDate,
                  status: nextStatus,
                  action: newTransaction
                    ? { insert: newTransaction }
                    : "skip_missing_rate",
                },
              },
            );
            if (updatedAt === null) {
              logger.log(
                `Recurring definition ${rec.id} changed; stopping stale catch-up.`
              );
              break;
            }

            expectedUpdatedAt = updatedAt;
            executionCount = occurrenceNumber;
            currentDueDate = nextDueDate;
            currentStatus = nextStatus;
            useDonationStore.getState().setLastDbFetchTimestamp(Date.now());
          }
        } catch (err) {
          logger.error(
            `RecurringTransactionsService: Error processing transaction ${rec.id}:`,
            err
          );
        }
      }
    } catch (error) {
      logger.error(
        "RecurringTransactionsService: Error in processDueTransactions:",
        error
      );
    }
  },
};
