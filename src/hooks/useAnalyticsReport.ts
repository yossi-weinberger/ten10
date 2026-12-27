import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { usePlatform } from "@/contexts/PlatformContext";
import { useDonationStore } from "@/lib/store";
import { useEffectiveCalendarType } from "@/lib/calendar/calendar-preview";
import { getCurrentLocalDate } from "@/lib/utils/local-date";
import {
  defaultFilters,
  reportDates,
  type Filters,
  type Mode,
  type Family,
} from "@/lib/analytics/report";
import { fetchReport, fetchSchedule } from "@/lib/data-layer/report.service";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import { logger } from "@/lib/logger";

type View = {
  filters: Filters;
  mode: Mode;
  family: Family;
  byChange: boolean;
  byNote: boolean;
  more: boolean;
};
const defaults: View = {
  filters: defaultFilters,
  mode: "tithe",
  family: "expenses",
  byChange: false,
  byNote: false,
  more: false,
};
// Keep drill-down state in memory only, scoped to the current account and history entry.
let remembered:
  | { owner: string; entry: string; view: View; scroll: number; focus?: string }
  | undefined;
function entryKey() {
  return (
    window.history.state?.__TSR_key ?? window.history.state?.key ?? "analytics"
  );
}
function readSaved(owner: string): View | undefined {
  try {
    const data = JSON.parse(
      localStorage.getItem("ten10:report-preset:" + owner) ?? "null",
    );
    if (
      !data ||
      !["tithe", "household"].includes(data.mode) ||
      !["income", "expenses"].includes(data.family) ||
      !["month", "year", "maaser", "all"].includes(data.selection)
    )
      return;
    return {
      ...defaults,
      mode: data.mode,
      family: data.family,
      byChange: data.byChange === true,
      byNote: data.byNote === true,
      filters: { selection: data.selection, offset: 0 },
    };
  } catch {
    return;
  }
}
function readMode(owner: string): Mode {
  try {
    return localStorage.getItem("ten10:analysis-view:" + owner) === "household"
      ? "household"
      : "tithe";
  } catch {
    return "tithe";
  }
}
export function useReportRequest<T>(
  load: () => ((signal: AbortSignal) => Promise<T>) | null,
  version: string,
) {
  const [result, set] = useState<{
    load: typeof load;
    version: string;
    value?: T;
    failed?: boolean;
  }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const task = load();
    if (!task) return;
    const controller = new AbortController();
    const run = async () => {
      try {
        const value = await task(controller.signal);
        if (!controller.signal.aborted) set({ load, version, value });
      } catch (e) {
        if (!controller.signal.aborted) {
          logger.error("Report unavailable", e);
          set({ load, version, failed: true });
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [load, attempt, version]);
  return {
    value:
      result?.load === load && result.version === version
        ? result.value
        : undefined,
    failed:
      result?.load === load && result.version === version && result.failed,
    retry: () => {
      set(undefined);
      retry((n) => n + 1);
    },
  };
}
export function useAnalyticsReport() {
  const { user } = useAuth(),
    { platform } = usePlatform();
  const id = user?.id ?? null,
    owner = platform + ":" + (id ?? "local");
  const enabled = platform === "desktop" || (platform === "web" && !!id);
  const currency = useDonationStore((s) => s.settings.defaultCurrency);
  const revision = useDonationStore((s) => s.lastDbFetchTimestamp);
  const calendar = useEffectiveCalendarType();
  const [today, setToday] = useState(() => getCurrentLocalDate());
  const [entry] = useState(entryKey);
  const [initial] = useState(() =>
    remembered?.owner === owner && remembered?.entry === entry
      ? remembered
      : undefined,
  );
  const restore = useRef(initial);
  const [view, setView] = useState<View>(
    () =>
      initial?.view ??
      readSaved(owner) ?? { ...defaults, mode: readMode(owner) },
  );
  function savePreset() {
    const { mode, family, byChange, byNote, filters } = view;
    try {
      localStorage.setItem(
        "ten10:report-preset:" + owner,
        JSON.stringify({
          mode,
          family,
          byChange,
          byNote,
          selection: filters.selection,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
  const patch = (v: Partial<View>) => {
    if (v.mode) {
      try {
        localStorage.setItem("ten10:analysis-view:" + owner, v.mode);
      } catch {
        /* Storage may be unavailable. */
      }
    }
    setView((old) => ({ ...old, ...v }));
  };
  const [refresh, update] = useState(0);
  const dates = useMemo(
    () => reportDates(view.filters, calendar, today),
    [view.filters, calendar, today],
  );
  const request = useCallback(
    () =>
      enabled
        ? (signal: AbortSignal) =>
            fetchReport(dates.range, dates.previous, id, currency, signal)
        : null,
    [enabled, id, dates, currency],
  );
  const scheduling = useCallback(
    () =>
      enabled
        ? (signal: AbortSignal) => fetchSchedule(today, id, signal)
        : null,
    [enabled, id, today],
  );
  const version = [platform, refresh, revision].join("/");
  const data = useReportRequest(request, version),
    schedule = useReportRequest(scheduling, version);
  const start = useRef(0);
  const pending = useRef(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    trackProductEvent("analytics_opened");
    const check = () => setToday(getCurrentLocalDate());
    const interval = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      window.removeEventListener("focus", check);
      window.clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    start.current = performance.now();
  }, [request]);
  useEffect(() => {
    if (!data.value) {
      if (data.failed)
        trackProductEvent("analytics_summary_ready", { status: "failed" });
      return;
    }
    const ms = performance.now() - start.current;
    trackProductEvent("analytics_summary_ready", {
      duration: ms < 500 ? "fast" : ms < 2000 ? "medium" : "slow",
      status:
        data.value.mixed || !data.value.report.verified ? "partial" : "ready",
    });
    if (pending.current) {
      pending.current = false;
      trackProductEvent("analytics_range_applied", {
        preset: view.filters.selection,
      });
      trackProductEvent("analytics_date_range_changed", {
        preset: view.filters.selection,
      });
    }
    const saved = restore.current;
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      const main = container.current?.closest("main");
      if (main) main.scrollTop = saved.scroll;
      if (saved.focus)
        document.getElementById(saved.focus)?.focus({ preventScroll: true });
      restore.current = undefined;
      trackProductEvent("analytics_return_restored", { success: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [data.value, data.failed, view.filters]);
  useEffect(() => {
    const main = container.current?.closest("main");
    const remember = () => {
      if (!restore.current)
        remembered = {
          owner,
          entry,
          view,
          scroll: main?.scrollTop ?? 0,
          focus: container.current?.contains(document.activeElement)
            ? document.activeElement?.id
            : remembered?.focus,
        };
    };
    remember();
    main?.addEventListener("scroll", remember);
    main?.addEventListener("focusin", remember);
    return () => {
      main?.removeEventListener("scroll", remember);
      main?.removeEventListener("focusin", remember);
    };
  }, [view, entry, owner, data.value]);
  function reload() {
    const main = container.current?.closest("main");
    restore.current = {
      owner,
      entry,
      view,
      scroll: main?.scrollTop ?? 0,
      focus: remembered?.focus,
    };
    update((n) => n + 1);
  }
  function choose(filters: Filters) {
    if (JSON.stringify(filters) === JSON.stringify(view.filters)) return;
    pending.current = true;
    patch({ filters });
  }
  return {
    view,
    savePreset,
    patch,
    choose,
    dates,
    today,
    calendar,
    currency,
    data,
    schedule,
    container,
    reload,
    id,
    platform,
  };
}
export type AnalyticsState = Omit<
  ReturnType<typeof useAnalyticsReport>,
  "container"
>;
