import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TransactionType } from "@/types/transaction";
import { cn } from "@/lib/utils";
import { BrandSaveIcon } from "@/components/brand/BrandSaveIcon";
import { SupportPayLink } from "@/components/support/SupportPayLink";

interface FormActionButtonsProps {
  isSubmitting: boolean;
  isSuccess: boolean;
  onCancel?: () => void;
  isEditMode?: boolean;
  selectedType?: TransactionType | "";
}

/** The submit button's text for each save state, when adding and when editing. */
const SUBMIT_LABELS = {
  add: {
    idle: "transactionForm.actions.submit",
    saving: "transactionForm.actions.submitting",
    saved: "transactionForm.messages.success",
  },
  edit: {
    idle: "transactionForm.actions.save",
    saving: "transactionForm.actions.saving",
    saved: "transactionForm.messages.updateSuccess",
  },
} as const;

export function FormActionButtons({
  isSubmitting,
  isSuccess,
  onCancel,
  isEditMode = false,
  selectedType,
}: FormActionButtonsProps) {
  const { t, i18n } = useTranslation("transactions");
  const isDonation = selectedType === "donation";
  // Success first: the form reports it while react-hook-form still says it is submitting.
  const saveState = isSuccess ? "saved" : isSubmitting ? "saving" : "idle";

  const submitButton = (
    // Disabled while saving and after success, but not dimmed: the symbol shows the progress.
    <Button
      type="submit"
      disabled={saveState !== "idle"}
      className={cn(
        "max-w-full disabled:opacity-100",
        isDonation && "h-auto min-h-9"
      )}
    >
      {saveState !== "idle" && <BrandSaveIcon status={saveState} />}
      {t(SUBMIT_LABELS[isEditMode ? "edit" : "add"][saveState])}
    </Button>
  );

  const cancelButton = onCancel && (
    <Button
      type="button"
      variant="outline"
      onClick={onCancel}
      className={cn("max-w-full", isDonation && "h-auto min-h-9")}
    >
      {t("transactionForm.actions.cancel")}
    </Button>
  );

  if (!isDonation) {
    return (
      <div className="flex w-full min-w-0 max-w-full flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-end">
        <div className="flex w-full min-w-0 max-w-full flex-wrap justify-end gap-3 md:w-auto">
          {cancelButton}
          {submitButton}
        </div>
      </div>
    );
  }

  // Donations: one row in main's order (support link, Cancel, Save). Save and Cancel keep
  // their natural size and the same end-aligned spot as for other types (Save at the far
  // left in Hebrew, far right in English) and never split up; the support link is added
  // before them, fills the free width below `md`, and wraps to its own line only when
  // under 6rem would remain.
  return (
    <div
      data-testid="donation-action-row"
      className="flex w-full min-w-0 max-w-full flex-wrap items-stretch justify-end gap-3"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            asChild
            className={cn(
              "h-auto min-h-9 min-w-0 grow basis-24 whitespace-normal px-2 sm:px-4 md:grow-0 md:basis-auto",
              "text-yellow-950 dark:text-yellow-900 rounded-md border-none",
              "bg-golden-static hover:bg-golden-hover dark:hover:bg-yellow-600 dark:hover:text-yellow-950",
              "brightness-90 hover:brightness-95 saturate-110",
              "ring-1 ring-white/30 shadow-[0_0_16px_rgba(218,165,32,0.28)] hover:shadow-[0_0_22px_rgba(218,165,32,0.42)]",
              "transition-all duration-300"
            )}
          >
            <SupportPayLink
              className="inline-flex max-w-full items-center justify-center gap-1.5 sm:gap-2"
              dir={i18n.dir()}
            >
              <img src="/donate.svg" alt="" className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
              {t("transactionForm.actions.donateToInstitute")}
              <ExternalLink className="hidden h-4 w-4 shrink-0 text-yellow-950 dark:text-yellow-900 sm:block" />
            </SupportPayLink>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[min(20rem,calc(100vw-2rem))]">
          <p className="whitespace-normal break-words text-start text-sm" dir={i18n.dir()}>
            {t("transactionForm.actions.donateTooltip")}
          </p>
        </TooltipContent>
      </Tooltip>
      <div className="flex max-w-full gap-3">
        {cancelButton}
        {submitButton}
      </div>
    </div>
  );
}
