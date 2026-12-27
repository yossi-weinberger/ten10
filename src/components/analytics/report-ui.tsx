import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { useReportLabels } from "@/hooks/useReportLabels";
import type { Transaction } from "@/types/transaction";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
export type Detail = {
  title: string;
  rows: Transaction[];
  prior?: Transaction[];
  kind: "ledger" | "category" | "recurring" | "day" | "total";
};
export type OpenDetail = (detail: Detail) => void;
export function Sensitive({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      {...PH_SENSITIVE_PROPS}
      className={cn(PH_SENSITIVE_PROPS.className, className)}
    >
      {children}
    </span>
  );
}
export function Amount({
  value,
  signed = false,
  className,
}: {
  value: number;
  signed?: boolean;
  className?: string;
}) {
  const labels = useReportLabels();
  return (
    <Sensitive className={cn("tabular-nums font-semibold", className)}>
      <bdi dir="ltr">{signed ? labels.signed(value) : labels.fmt(value)}</bdi>
    </Sensitive>
  );
}
