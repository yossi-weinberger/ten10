import { useTranslation } from "react-i18next";
import { UseFormReturn } from "react-hook-form";
import {
  FormField,
  FormItem,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { FlagToggleButton } from "@/components/forms/transaction-form-parts/FlagToggleButton";
import type { TransactionFormValues } from "@/lib/schemas";
import { TransactionType } from "@/types/transaction";
import { useDonationStore } from "@/lib/store";
import { useGuideHelp } from "@/components/guides/useGuideHelp";
import { FLAG_GUIDES, isPublishedGuideSlug } from "@/lib/guides/registry";

interface TransactionCheckboxesProps {
  form: UseFormReturn<TransactionFormValues>;
  selectedType: TransactionType | "";
  isExemptChecked?: boolean;
}

export function TransactionCheckboxes({
  form,
  selectedType,
  isExemptChecked,
}: TransactionCheckboxesProps) {
  const { t } = useTranslation("transactions");
  // `guides` is lazy: no Suspense here, the help button shows once it has loaded.
  const { t: tGuides, ready: guidesReady } = useTranslation("guides", {
    useSuspense: false,
  });
  const { openGuide, guideSheet } = useGuideHelp();
  const trackChomeshSeparately = useDonationStore(
    (state) => state.settings.trackChomeshSeparately
  );
  const isChomeshChecked = form.watch("is_chomesh");
  const isRecognizedChecked = form.watch("isRecognized");
  const isFromPersonalFundsChecked = form.watch("isFromPersonalFunds");

  const renderToggleButton = (
    name: keyof TransactionFormValues,
    labelKey: string,
    tooltipKey: string,
    isDisabled: boolean = false,
    onToggleOverride?: (
      currentValue: boolean,
      onChange: (val: boolean) => void
    ) => void,
    isGolden: boolean = false,
    onboardingId?: string
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => {
        // Ensure boolean value for type safety
        const isChecked = !!field.value;

        return (
          <FormItem
            className="flex-1 min-w-[100px] max-w-[160px]"
            data-onboarding={onboardingId}
          >
            <FormControl>
              <FlagToggleButton
                checked={isChecked}
                disabled={isDisabled}
                isGolden={isGolden}
                label={t(labelKey)}
                tooltip={t(tooltipKey)}
                onHelp={
                  guidesReady &&
                  FLAG_GUIDES[labelKey] &&
                  isPublishedGuideSlug(FLAG_GUIDES[labelKey].target.slug)
                    ? () =>
                        openGuide(
                          FLAG_GUIDES[labelKey].target,
                          FLAG_GUIDES[labelKey].field
                        )
                    : undefined
                }
                helpLabel={guidesReady ? tGuides("help.fullExplanation") : undefined}
                onToggle={() => {
                  if (onToggleOverride) {
                    onToggleOverride(isChecked, field.onChange);
                  } else {
                    field.onChange(!isChecked);
                  }
                }}
              />
            </FormControl>
            {/* Surface Zod refinement errors (e.g. is_chomesh combinations)
                so a blocked save is no longer silent. */}
            <FormMessage className="text-center text-xs" />
          </FormItem>
        );
      }}
    />
  );

  return (
    <div
      className="mt-2 flex w-fit max-w-full flex-row flex-wrap justify-center gap-3 mx-auto"
      data-onboarding="transaction-flags"
    >
      {selectedType === "income" && (
        <>
          {/* Exempt Income */}
          {renderToggleButton(
            "isExempt",
            "transactionForm.exemptIncome.label",
            "transactionForm.exemptIncome.tooltip",
            !!isChomeshChecked,
            (isChecked, onChange) => {
              if (isChomeshChecked) return;
              onChange(!isChecked);
            }
          )}

          {/* Chomesh */}
          {renderToggleButton(
            "is_chomesh",
            "transactionForm.chomesh.label",
            "transactionForm.chomesh.tooltip",
            !!isExemptChecked,
            (isChecked, onChange) => {
              if (isExemptChecked) return;
              onChange(!isChecked);
            },
            true // Activate golden mode for Chomesh
          )}
        </>
      )}

      {selectedType === "expense" && (
        <>
          {/* Recognized expense for maaser (10%) - mutually exclusive with chomesh */}
          {renderToggleButton(
            "isRecognized",
            "transactionForm.recognizedExpense.label",
            "transactionForm.recognizedExpense.tooltip",
            !!isChomeshChecked,
            (isChecked, onChange) => {
              if (isChomeshChecked) return;
              onChange(!isChecked);
            }
          )}

          {/* Recognized expense for chomesh (20%) - always visible, mutually exclusive with maaser */}
          {renderToggleButton(
            "is_chomesh",
            "transactionForm.chomeshExpense.label",
            "transactionForm.chomeshExpense.tooltip",
            !!isRecognizedChecked,
            (isChecked, onChange) => {
              if (isRecognizedChecked) return;
              onChange(!isChecked);
            },
            true // Golden mode
          )}
        </>
      )}

      {selectedType === "donation" && (
        <>
          {/* Chomesh for donation - only when trackChomeshSeparately is ON */}
          {trackChomeshSeparately &&
            renderToggleButton(
              "is_chomesh",
              "transactionForm.chomeshDonation.label",
              "transactionForm.chomeshDonation.tooltip",
              !!isFromPersonalFundsChecked,
              (isChecked, onChange) => {
                if (isFromPersonalFundsChecked) return;
                onChange(!isChecked);
              },
              true // Golden mode
            )}

          {renderToggleButton(
            "isFromPersonalFunds",
            "transactionForm.personalFunds.label",
            "transactionForm.personalFunds.tooltip",
            trackChomeshSeparately && !!isChomeshChecked,
            (isChecked, onChange) => {
              if (trackChomeshSeparately && isChomeshChecked) return;
              onChange(!isChecked);
            }
          )}
        </>
      )}

      {renderToggleButton(
        "is_recurring",
        "transactionForm.recurringTransaction.isRecurring",
        "transactionForm.recurringTransaction.tooltip",
        false,
        undefined,
        false,
        "recurring-toggle"
      )}
      {guideSheet}
    </div>
  );
}
