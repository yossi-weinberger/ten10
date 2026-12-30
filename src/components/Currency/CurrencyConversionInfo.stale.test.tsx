// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import i18next, { type i18n as I18n } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { CurrencyConversionInfo } from "./CurrencyConversionInfo";
import en from "../../../public/locales/en/currency-features.json";
import he from "../../../public/locales/he/currency-features.json";

const fetchExchangeRateQuote = vi.hoisted(() => vi.fn());

vi.mock("@/lib/services/exchange-rate.service", () => ({
  ExchangeRateService: {
    fetchExchangeRateQuote: (...args: unknown[]) => fetchExchangeRateQuote(...args),
  },
}));

vi.mock("@/lib/calendar/use-display-date", () => ({
  useDisplayDate: () => (date: string) => ({
    primary: date,
    secondary: null,
  }),
}));

vi.mock("@/lib/store", () => ({
  useDonationStore: (
    selector: (state: { settings: { defaultCurrency: string } }) => unknown,
  ) => selector({ settings: { defaultCurrency: "ILS" } }),
}));

type CopyI18n = I18n & {
  use: (plugin: unknown) => CopyI18n;
  init: (options: object) => Promise<unknown>;
  changeLanguage: (language: string) => Promise<unknown>;
};

const i18n = (i18next as unknown as { createInstance: () => CopyI18n }).createInstance();

async function renderLive(language: "en" | "he") {
  await i18n.changeLanguage(language);
  return render(
    <I18nextProvider i18n={i18n}>
      <CurrencyConversionInfo amount={100} currency="USD" mode="live" />
    </I18nextProvider>,
  );
}

describe("CurrencyConversionInfo stale-rate notice", () => {
  beforeAll(async () => {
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

    await i18n.use(initReactI18next).init({
      lng: "en",
      fallbackLng: "en",
      resources: {
        en: { "currency-features": en },
        he: { "currency-features": he },
      },
      ns: ["currency-features"],
      defaultNS: "currency-features",
      interpolation: { escapeValue: false },
    });
  });

  afterEach(() => {
    cleanup();
    fetchExchangeRateQuote.mockReset();
  });

  it.each([
    ["en", en.conversion.autoRate.staleNotice.replace("{{date}}", "2026-10-18")],
    ["he", he.conversion.autoRate.staleNotice.replace("{{date}}", "2026-10-18")],
  ] as const)("renders the dated %s stale notice for a fallback rate", async (language, notice) => {
    fetchExchangeRateQuote.mockResolvedValue({
      rate: 3.7124,
      isStale: true,
      asOf: "2026-10-18",
    });

    await renderLive(language);

    expect(await screen.findByText(notice)).toBeInTheDocument();
  });

  it.each([
    ["en", en.conversion.autoRate.staleNoticeUndated],
    ["he", he.conversion.autoRate.staleNoticeUndated],
  ] as const)("renders the undated %s stale notice when the date is unknown", async (language, notice) => {
    fetchExchangeRateQuote.mockResolvedValue({
      rate: 3.7124,
      isStale: true,
      asOf: null,
    });

    await renderLive(language);

    expect(await screen.findByText(notice)).toBeInTheDocument();
  });

  it.each([
    ["en", en.conversion.autoRate.staleNotice.replace("{{date}}", "2026-10-18")],
    ["he", he.conversion.autoRate.staleNotice.replace("{{date}}", "2026-10-18")],
  ] as const)(
    "does not render the stale notice after a live %s fetch",
    async (language, notice) => {
      fetchExchangeRateQuote.mockResolvedValue({
        rate: 3.7124,
        isStale: false,
        asOf: "2026-10-18",
      });

      await renderLive(language);

      await waitFor(() => {
        expect(fetchExchangeRateQuote).toHaveBeenCalled();
      });
      expect(screen.queryByText(notice)).not.toBeInTheDocument();
      expect(screen.queryByText(en.conversion.autoRate.staleNoticeUndated)).not.toBeInTheDocument();
      expect(screen.queryByText(he.conversion.autoRate.staleNoticeUndated)).not.toBeInTheDocument();
    },
  );
});
