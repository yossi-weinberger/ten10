import { useState, lazy, Suspense } from "react";
import { Pencil } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetHeader,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { family, total } from "@/lib/analytics/report";
import type { Transaction } from "@/types/transaction";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Amount, Sensitive, type Detail } from "./report-ui";
import { Checkbox } from "@/components/ui/checkbox";
const BulkEditor = lazy(async () => ({
  default: (await import("./ReportBulkEdit")).ReportBulkEdit,
}));
const Editor = lazy(async () => ({
  default: (await import("@/components/TransactionsTable/TransactionEditModal"))
    .TransactionEditModal,
}));
export function ReportDetails({
  detail,
  close,
  refresh,
}: {
  detail: Detail;
  close: () => void;
  refresh: () => void;
}) {
  const { t, i18n, date, label } = useReportLabels();
  const [selected, select] = useState<string[]>([]);
  const [bulk, setBulk] = useState(false);
  const [editing, edit] = useState<Transaction | null>(null);
  const [prior, compare] = useState(
    !detail.rows.length && !!detail.prior?.length,
  );
  const [limit, more] = useState(40);
  const rows = prior ? (detail.prior ?? []) : detail.rows;
  return (
    <Sheet
      open
      onOpenChange={(v) => {
        if (!v && !editing && !bulk) close();
      }}
    >
      <SheetContent
        side={i18n.dir() === "rtl" ? "left" : "right"}
        dir={i18n.dir()}
        className="w-full overflow-y-auto px-5 pt-14 sm:max-w-lg"
      >
        <SheetHeader>
          <SheetTitle className="break-words text-start">
            <Sensitive>{detail.title}</Sensitive>
          </SheetTitle>
          <SheetDescription className="text-start">
            {t("analytics.report.raw")}
          </SheetDescription>
        </SheetHeader>
        {!!detail.prior?.length && (
          <Button
            variant="outline"
            className="my-3"
            onClick={() => {
              select([]);
              compare(!prior);
              more(40);
            }}
          >
            {prior
              ? t("analytics.report.selected")
              : t("analytics.report.before")}
          </Button>
        )}
        <div className="my-3 flex flex-wrap justify-between gap-2 text-sm">
          <Sensitive>
            {t("analytics.report.entries", { n: rows.length })}
          </Sensitive>
          {new Set(rows.map(family)).size === 1 && (
            <Amount value={total(rows)} />
          )}
        </div>
        {selected.length > 0 && (
          <div className="sticky top-0 z-10 flex flex-wrap gap-1 bg-background py-2">
            <Button size="sm" onClick={() => setBulk(true)}>
              {t("analytics.report.bulk")}{" "}
              <Sensitive>{selected.length}</Sensitive>
            </Button>
            <Button size="sm" variant="ghost" onClick={() => select([])}>
              {t("analytics.report.clear")}
            </Button>
          </div>
        )}
        {rows.slice(0, limit).map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 border-t py-4"
          >
            {rows.length > 1 && row.type !== "initial_balance" && (
              <label className="flex min-h-10 cursor-pointer items-center px-1">
                <Checkbox
                  aria-label={t("analytics.report.select")}
                  checked={selected.includes(row.id)}
                  onCheckedChange={(v) =>
                    select((old) =>
                      v ? [...old, row.id] : old.filter((id) => id !== row.id),
                    )
                  }
                />
              </label>
            )}
            <div className="min-w-0 flex-1 break-words">
              <Sensitive className="block font-semibold">
                <bdi>
                  {row.recipient ||
                    row.description ||
                    label(
                      "category",
                      row.category ?? "",
                      family(row) ?? "expenses",
                    )}
                </bdi>
              </Sensitive>
              <Sensitive className="block text-sm">
                <bdi>{date(row.date)}</bdi> ·{" "}
                {t("analytics.report.types." + row.type)}
                {row.is_chomesh && (
                  <> · {t("analytics.report.chomesh_balance")}</>
                )}
                {row.source_recurring_id && (
                  <> · {t("analytics.report.order")}</>
                )}
              </Sensitive>
            </div>
            <Amount value={row.amount} />
            {row.type !== "initial_balance" && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("analytics.report.edit")}
                onClick={() => edit(row)}
              >
                <Pencil />
              </Button>
            )}
          </div>
        ))}
        {rows.length > limit && (
          <Button variant="outline" onClick={() => more(limit + 40)}>
            {t("analytics.report.more")}
          </Button>
        )}
        {bulk && (
          <Suspense fallback={<p>{t("analytics.loading")}</p>}>
            <BulkEditor
              rows={rows.filter((r) => selected.includes(r.id))}
              cancel={() => setBulk(false)}
              done={() => {
                close();
                refresh();
              }}
            />
          </Suspense>
        )}
        {editing && (
          <Suspense fallback={<p>{t("analytics.loading")}</p>}>
            <Editor
              isOpen
              transaction={editing}
              onClose={() => edit(null)}
              onSubmitSuccess={() => {
                close();
                refresh();
              }}
            />
          </Suspense>
        )}
      </SheetContent>
    </Sheet>
  );
}
