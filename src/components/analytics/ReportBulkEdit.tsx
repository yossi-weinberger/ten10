import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePlatform } from "@/contexts/PlatformContext";
import { BulkEditDialog } from "@/components/TransactionsTable/BulkEditDialog";
import { BulkEditFields } from "@/components/TransactionsTable/BulkEditFields";
import { useTableTransactionsStore } from "@/lib/tableTransactions/tableTransactions.store";
import {
  INITIAL_BULK_FIELD_ACTIONS,
  assertBulkPatch,
  buildBulkPatch,
  getBulkCategoryFamily,
  getBulkEditAvailability,
  getSharedBulkValues,
  normalizeBulkFieldActions,
} from "@/lib/tableTransactions/bulkActions";
import type { Transaction } from "@/types/transaction";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";

export function ReportBulkEdit({
  rows,
  cancel,
  done,
}: {
  rows: Transaction[];
  cancel: () => void;
  done: () => void;
}) {
  const { t, i18n } = useTranslation("data-tables");
  const { platform } = usePlatform();
  const [actions, set] = useState(INITIAL_BULK_FIELD_ACTIONS);
  const pending = useTableTransactionsStore((s) => s.bulkLoading);
  const update = useTableTransactionsStore((s) => s.updateTransactionsBulk);
  const count = rows.length;
  const allowed = (field: "category" | "recipient" | "payment_method") =>
    getBulkEditAvailability({ kind: "transaction", rows, field }).allowed;
  const patch = buildBulkPatch(normalizeBulkFieldActions(actions));
  async function submit() {
    if (!count || pending || (platform !== "desktop" && platform !== "web"))
      return;
    try {
      assertBulkPatch(patch);
      const result = await update(
        rows.map((r) => r.id),
        patch,
        platform,
      );
      toast.success(t("bulkEdit.transactions.toast.success", { count }));
      if (result.refreshError) toast.warning(t("bulkFeedback.refreshWarning"));
      done();
    } catch {
      toast.error(t("bulkEdit.transactions.toast.error", { count }));
    }
  }
  return (
    <BulkEditDialog
      open
      onOpenChange={(v) => {
        if (!v) cancel();
      }}
      title={t("bulkEdit.transactions.title")}
      description={t("bulkEdit.transactions.description", { count })}
      cancelLabel={t("actions.cancel")}
      submitLabel={t("bulkEdit.submit")}
      pendingLabel={t("bulkEdit.pending")}
      pending={pending}
      submitDisabled={!Object.keys(patch).length}
      onSubmit={submit}
      dir={i18n.dir()}
    >
      <div {...PH_SENSITIVE_PROPS}>
        <BulkEditFields
          pending={pending}
          actions={actions}
          availability={{
            description: true,
            category: allowed("category"),
            payment_method: allowed("payment_method"),
            recipient: allowed("recipient"),
            is_chomesh: false,
          }}
          categoryFamily={getBulkCategoryFamily(rows)}
          chomeshType={null}
          sharedValues={getSharedBulkValues(rows)}
          onActionsChange={set}
        />
      </div>
    </BulkEditDialog>
  );
}
