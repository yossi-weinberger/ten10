// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ImportPreviewRow } from "@/lib/import/import-session.types";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: (ns?: string) => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (ns === "transactions" && key.startsWith("transactionForm.transactionType.")) {
        return key.slice("transactionForm.transactionType.".length);
      }
      if (opts && Object.keys(opts).length > 0) {
        return `${key}:${JSON.stringify(opts)}`;
      }
      return key;
    },
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

vi.mock("@/lib/calendar/use-display-date", () => ({
  useDisplayDate: () => (isoDate: string) => ({ primary: isoDate, secondary: null }),
}));

vi.mock("@/lib/store", () => ({
  useDonationStore: (
    select: (state: { settings: { defaultCurrency: string } }) => unknown,
  ) => select({ settings: { defaultCurrency: "ILS" } }),
}));

vi.mock("@/lib/utils/export-pdf", () => ({ exportTransactionsToPDF: vi.fn() }));

vi.mock("@/lib/category-registry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/category-registry")>();
  return {
    ...actual,
    formatCategory: (
      _base: "income" | "expense" | undefined | null,
      value: string | null | undefined,
    ) => (value === "food" ? "מזון" : value ?? ""),
  };
});

vi.mock("./ImportRowEditModal", () => ({
  ImportRowEditModal: () => null,
}));

import { ImportReviewTable } from "./ImportReviewTable";

function baseNormalized(
  overrides: Partial<NonNullable<ImportPreviewRow["normalized"]>> = {},
): NonNullable<ImportPreviewRow["normalized"]> {
  return {
    date: "2026-01-15",
    amount: 100,
    currency: "ILS",
    type: "expense",
    description: "Desk",
    category: "food",
    recipient: null,
    payment_method: null,
    is_chomesh: false,
    original_amount: null,
    original_currency: null,
    conversion_rate: null,
    conversion_date: null,
    rate_source: null,
    source_recurring_id: null,
    occurrence_number: null,
    ...overrides,
  };
}

function row(overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  const { normalized, ...rest } = overrides;
  return {
    id: "r1",
    rowNumber: 3,
    raw: {},
    mapped: {},
    status: "ready",
    issues: [],
    approved: true,
    ...rest,
    normalized: normalized ?? baseNormalized(),
  };
}

afterEach(() => cleanup());

describe("ImportReviewTable B4a", () => {
  it("uses selectRowAria and keeps the desktop edit button", () => {
    render(
      <ImportReviewTable
        rows={[row({ normalized: baseNormalized({ category: null }) })]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: 'review.selectRowAria:{"row":3}' }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "review.editRow" })).toBeInTheDocument();
    expect(screen.queryByText("Select row")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Row /)).not.toBeInTheDocument();
  });

  it("uses the bulk select label in select mode", () => {
    render(
      <ImportReviewTable
        rows={[row()]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
        selectMode
        selectedIds={new Set()}
        onToggleSelect={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: 'review.bulk.selectRowAria:{"row":3}' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: 'review.selectRowAria:{"row":3}' }),
    ).not.toBeInTheDocument();
  });

  it("truncates long category and recipient values but keeps them in the DOM", () => {
    const longValue = "x".repeat(60);
    render(
      <ImportReviewTable
        rows={[
          row({
            normalized: baseNormalized({
              category: longValue,
              recipient: longValue,
            }),
          }),
        ]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
      />,
    );

    const matches = screen.getAllByTitle(longValue);
    expect(matches.length).toBeGreaterThanOrEqual(2);
    for (const el of matches) {
      expect(el).toHaveClass("truncate");
      expect(el).toHaveTextContent(longValue);
    }
  });
});

describe("ImportReviewTable stacking", () => {
  it("isolates the sticky header so it stays under the wizard footer", () => {
    const { container } = render(
      <ImportReviewTable
        rows={[row({})]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
      />,
    );

    const thead = container.querySelector("thead");
    expect(thead).toHaveClass("sticky", "top-0", "z-20");
    const scroller = container.querySelector("table")?.parentElement;
    expect(scroller).toHaveClass("isolate", "overflow-auto");
  });
});

describe("ImportReviewTable category labels", () => {
  it("shows the localized label for a known category key", () => {
    render(
      <ImportReviewTable
        rows={[row()]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
      />,
    );

    expect(screen.getByText("מזון")).toBeInTheDocument();
    expect(screen.queryByText("food")).not.toBeInTheDocument();
  });

  it("shows a custom category name as-is", () => {
    render(
      <ImportReviewTable
        rows={[
          row({
            normalized: baseNormalized({ category: "Gym Membership" }),
          }),
        ]}
        onToggleApproval={vi.fn()}
        onBulkToggle={vi.fn()}
        onUpdateRow={vi.fn()}
        existingTransactions={[]}
        recurringTransactions={[]}
      />,
    );

    expect(screen.getByText("Gym Membership")).toBeInTheDocument();
  });
});
