// @vitest-environment jsdom

import {
  act,
  render,
  screen,
  fireEvent,
  cleanup,
} from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { formatCurrency } from "@/lib/utils/currency";
import { describe, expect, it, vi, afterEach, beforeAll } from "vitest";
import { AnalyticsPage } from "./AnalyticsPage";

beforeAll(() => {
  Object.defineProperty(window, "localStorage", {
    value: {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      length: 0,
      key: vi.fn(() => null),
    },
    writable: true,
  });
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => undefined },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "test-user", email: "test@example.com" },
  }),
}));

vi.mock("@/contexts/PlatformContext", () => ({
  usePlatform: () => ({ platform: "web" }),
}));

import { buildReport } from "@/lib/analytics/report";
import { accumulateTitheBalance } from "@/lib/analytics/maaser-year-summary";
import type { Transaction } from "@/types/transaction";
import { fetchReport } from "@/lib/data-layer/report.service";
vi.mock("@/lib/store", () => ({
  useDonationStore: (fn: (s: unknown) => unknown) =>
    fn({
      settings: {
        defaultCurrency: "ILS",
        calendarType: "gregorian",
        showSecondaryDate: false,
      },
    }),
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({
  trackProductEvent: vi.fn(),
}));
vi.mock("@/lib/data-layer/report.service", () => ({
  fetchReport: vi.fn(),
  fetchReportRows: async () => [],
  fetchSchedule: async () => ({ orders: [], posted: [] }),
}));
vi.mock("@/lib/i18n", () => ({ default: { t: (key: string) => key } }));
const rows = [
  {
    type: "expense",
    currency: "ILS",
    id: "a",
    category: "Groceries",
    date: "2026-11-01",
    amount: 50,
  },
  {
    type: "expense",
    currency: "ILS",
    id: "b",
    category: "Transport",
    date: "2026-11-02",
    amount: 150,
  },
] as Transaction[];
const report = buildReport(
  rows,
  [],
  accumulateTitheBalance([]),
  accumulateTitheBalance(rows),
);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("AnalyticsPage", () => {
  it("masks data and drilldown labels while leaving the page controls visible", async () => {
    vi.mocked(fetchReport).mockResolvedValue({
      report,
      mixed: false,
      last: undefined,
    });
    render(
      <TooltipProvider>
        <AnalyticsPage />
      </TooltipProvider>,
    );
    await screen.findByText("analytics.report.settled");
    fireEvent.click(screen.getByText("analytics.report.household"));
    for (const key of [
      "analytics.title",
      "dateRange.custom",
      "analytics.report.month",
      "analytics.exportPdf",
      "analytics.categories.title",
      "analytics.categories.tabExpenses",
    ]) {
      const el = screen.queryByLabelText(key) ?? screen.getByText(key);
      expect(el.closest("[data-ph-mask]")).toBeNull();
    }
    for (const key of ["75.0%", "Groceries", formatCurrency(50, "ILS", "en")]) {
      const mask = screen.getByText(key).closest("[data-ph-mask]");
      expect(mask?.classList.contains("ph-mask")).toBe(true);
      expect(mask?.classList.contains("ph-sensitive")).toBe(true);
    }
    fireEvent.click(screen.getByText("Groceries"));
    expect(
      screen.getByRole("dialog").querySelector("[data-ph-mask]"),
    ).toBeTruthy();
  });
  it("prevents a misleading PDF when totals do not reconcile", async () => {
    vi.mocked(fetchReport).mockResolvedValue({
      report: { ...report, verified: false },
      mixed: false,
      last: undefined,
    });
    render(<AnalyticsPage />);
    await screen.findByText("analytics.report.mismatch");
    expect(
      screen.getByLabelText("analytics.exportPdf").hasAttribute("disabled"),
    ).toBe(true);
  });
});

it("ignores late results from the previous range and disables export in flight", async () => {
  const current = { report, mixed: false, last: undefined };
  let resolve!: (data: typeof current) => void;
  const first = new Promise<typeof current>((r) => {
    resolve = r;
  });
  vi.mocked(fetchReport).mockReturnValueOnce(first).mockResolvedValue(current);
  render(<AnalyticsPage />);
  expect(
    screen.getByLabelText("analytics.exportPdf").hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(screen.getByText("analytics.report.year"));
  await screen.findByText("analytics.report.details");
  expect(vi.mocked(fetchReport).mock.calls[0][4].aborted).toBe(true);
  await act(async () => {
    resolve({ ...current, mixed: true });
    await first;
  });
  expect(screen.queryByText("analytics.report.mixed")).toBeNull();
  expect(
    screen.getByLabelText("analytics.exportPdf").hasAttribute("disabled"),
  ).toBe(false);
});

it("preserves the previous report during reload and prevents exporting it", async () => {
  window.history.replaceState({ key: "reload-test" }, "");
  const result = { report, mixed: false, last: undefined };
  let resolve!: (data: typeof result) => void;
  const next = new Promise<typeof result>((r) => {
    resolve = r;
  });
  vi.mocked(fetchReport)
    .mockResolvedValueOnce(result)
    .mockReturnValueOnce(next);
  render(<AnalyticsPage />);
  const summary = await screen.findByText("analytics.report.details");
  fireEvent.click(screen.getByText("analytics.report.year"));
  expect(summary.closest("[aria-busy=true]")).toBeTruthy();
  expect(summary.closest("[inert]")).toBeTruthy();
  expect(
    screen.getByLabelText("analytics.exportPdf").hasAttribute("disabled"),
  ).toBe(true);
  await act(async () => {
    resolve(result);
    await next;
  });
  expect(screen.queryByText("analytics.report.updating")).toBeNull();
  expect(
    screen.getByLabelText("analytics.exportPdf").hasAttribute("disabled"),
  ).toBe(false);
});
