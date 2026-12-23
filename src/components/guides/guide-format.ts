import { formatCurrency } from "@/lib/utils/currency";

/**
 * ILS money for interactive guide sims (maaser-vs-chomesh, transaction-types).
 * Callers that show a magnitude (e.g. balance change) pass Math.abs themselves.
 */
export function formatGuideMoney(value: number, language: string): string {
  return formatCurrency(value, "ILS", language);
}

/**
 * Plain locale number for guide sims (no currency symbol).
 * Same maximumFractionDigits: 2 contract both guides used before the extract.
 */
export function formatGuideNumber(value: number, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    value,
  );
}
