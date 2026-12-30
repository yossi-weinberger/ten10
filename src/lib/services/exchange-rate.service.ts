import { logger } from "@/lib/logger";
import { getPlatform } from "@/lib/platformManager";
import { CurrencyCode } from "@/lib/currencies";
import { formatLocalDate, getCurrentLocalDate } from "@/lib/utils/local-date";
import { roundExchangeRate } from "../../../supabase/functions/_shared/transaction-domain/currency-rules.ts";
import { fetchExchangeRateFromProviders } from "../../../supabase/functions/_shared/transaction-domain/exchange-rates.ts";
// import { invoke } from "@tauri-apps/api/core"; // STATIC IMPORT REMOVED - using dynamic imports instead

const rateCache: Record<string, { rate: number; timestamp: number }> = {};
const CACHE_DURATION = 1000 * 60 * 60; // 1 hour

/** A resolved rate plus whether it came from cache/last-known fallback. */
export interface ExchangeRateQuote {
  rate: number;
  /** True when live providers failed (or the client is offline) and an older rate was reused. */
  isStale: boolean;
  /** Local calendar date (YYYY-MM-DD) when this rate was obtained, if known. */
  asOf: string | null;
}

function quoteFromCache(
  cached: { rate: number; timestamp: number },
  isStale: boolean,
): ExchangeRateQuote {
  return {
    rate: cached.rate,
    isStale,
    asOf: formatLocalDate(new Date(cached.timestamp)),
  };
}

function asOfFromStoredDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? null;
}

/** Accept the current `{ rate, conversion_date }` payload and a legacy bare number. */
function parseDesktopLastKnownRate(
  result: unknown,
): { rate: number; asOf: string | null } | null {
  if (typeof result === "number" && Number.isFinite(result)) {
    return { rate: result, asOf: null };
  }
  if (!result || typeof result !== "object") return null;

  const record = result as {
    rate?: unknown;
    conversion_date?: unknown;
    conversionDate?: unknown;
  };
  if (typeof record.rate !== "number" || !Number.isFinite(record.rate)) {
    return null;
  }

  return {
    rate: record.rate,
    asOf: asOfFromStoredDate(record.conversion_date ?? record.conversionDate),
  };
}

export const ExchangeRateService = {
  async isOnline(): Promise<boolean> {
    return navigator.onLine;
  },

  async fetchExchangeRate(from: CurrencyCode, to: CurrencyCode): Promise<number | null> {
    const quote = await this.fetchExchangeRateQuote(from, to);
    return quote?.rate ?? null;
  },

  async fetchExchangeRateQuote(
    from: CurrencyCode,
    to: CurrencyCode,
  ): Promise<ExchangeRateQuote | null> {
    if (from === to) {
      return { rate: 1, isStale: false, asOf: getCurrentLocalDate() };
    }

    const cacheKey = `${from}-${to}`;
    const cached = rateCache[cacheKey];
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      logger.log(`ExchangeRateService: Returning cached rate for ${from} -> ${to}: ${cached.rate}`);
      return quoteFromCache(cached, false);
    }

    if (!navigator.onLine) {
      logger.warn(`ExchangeRateService: Offline, cannot fetch rate for ${from} -> ${to}`);
      return this.getLastKnownQuote(from, to);
    }

    const fetched = await fetchExchangeRateFromProviders(from, to, fetch);
    if (!fetched) {
      logger.error(`ExchangeRateService: All providers failed for ${from} -> ${to}`);
      return this.getLastKnownQuote(from, to);
    }

    const { rate, provider } = fetched;
    const roundedRate = roundExchangeRate(rate);
    const timestamp = Date.now();

    rateCache[cacheKey] = { rate: roundedRate, timestamp };

    // Also cache the reverse rate from the unrounded forward rate.
    const reverseCacheKey = `${to}-${from}`;
    const reverseRate = roundExchangeRate(1 / rate);
    rateCache[reverseCacheKey] = { rate: reverseRate, timestamp };

    logger.log(
      `ExchangeRateService: Got rate from "${provider}" for ${from} -> ${to}: ${roundedRate}`,
    );
    return {
      rate: roundedRate,
      isStale: false,
      asOf: formatLocalDate(new Date(timestamp)),
    };
  },

  async getLastKnownRate(from: CurrencyCode, to: CurrencyCode): Promise<number | null> {
    const quote = await this.getLastKnownQuote(from, to);
    return quote?.rate ?? null;
  },

  async getLastKnownQuote(
    from: CurrencyCode,
    to: CurrencyCode,
  ): Promise<ExchangeRateQuote | null> {
    const platform = getPlatform();

    // Attempt to get from cache first (maybe older than 1 hour but better than nothing)
    const cacheKey = `${from}-${to}`;
    const cached = rateCache[cacheKey];
    if (cached) {
      logger.log(`ExchangeRateService: Returning stale cached rate for ${from} -> ${to}: ${cached.rate}`);
      return quoteFromCache(cached, true);
    }

    if (platform === "desktop") {
      try {
        // Dynamic import to avoid bundling Tauri in web builds
        const { invoke } = await import("@tauri-apps/api/core");
        // Invoke Rust command to get last known rate from DB
        const stored = await invoke<unknown>("get_last_known_rate", { fromCurrency: from, toCurrency: to });
        const parsed = parseDesktopLastKnownRate(stored);
        if (parsed) {
          logger.log(`ExchangeRateService: Retrieved last known rate from DB for ${from} -> ${to}: ${parsed.rate}`);
          return { rate: parsed.rate, isStale: true, asOf: parsed.asOf };
        }
      } catch (error) {
        logger.error("ExchangeRateService: Error fetching last known rate from DB:", error);
      }
    }

    // For Web, we currently don't have a way to query "last transaction" easily without a new RPC or complex query.
    // We could rely on local store if we had access to it here, but services are usually stateless or independent.
    // For now, return null if not found.
    return null;
  },
};
