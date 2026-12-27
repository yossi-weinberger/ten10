import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { usePlatform } from "@/contexts/PlatformContext";
import { useDonationStore } from "@/lib/store";
import { useEffectiveCalendarType } from "@/lib/calendar/calendar-preview";
import { getCurrentLocalDate } from "@/lib/utils/local-date";
import { reportDates, type Filters, type Mode } from "@/lib/analytics/report";
import { fetchReport, fetchSchedule } from "@/lib/data-layer/report.service";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import { logger } from "@/lib/logger";

import {
  type ReportView as View,
  defaultView as defaults,
  parsePreset,
  readPreset,
  storePreset,
} from "@/lib/analytics/report-preferences";
// Keep drill-down state in memory only, scoped to the current account and history entry.
let remembered:
  | { owner: string; entry: string; view: View; scroll: number; focus?: string }
  | undefined;
function entryKey() {
  return (
    window.history.state?.__TSR_key ?? window.history.state?.key ?? "analytics"
  );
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
  scope = "",
) {
  const [result, set] = useState<{
    load: typeof load;
    scope: string;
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
        if (!controller.signal.aborted) set({ load, scope, version, value });
      } catch (e) {
        if (!controller.signal.aborted) {
          logger.error("Report unavailable", e);
          set({ load, scope, version, failed: true });
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [load, attempt, version, scope]);
  return {
    previous: result?.scope === scope ? result.value : undefined,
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
  const globalCalendar = useEffectiveCalendarType();
  const canSwitch = useDonationStore(
    (s) => s.settings.calendarType === "hebrew" || s.settings.showSecondaryDate,
  );
  const [today, setToday] = useState(() => getCurrentLocalDate());
  const [entry] = useState(entryKey);
  const [initial] = useState(() =>
    remembered?.owner === owner && remembered?.entry === entry
      ? remembered
      : undefined,
  );
  const restore = useRef(initial);
  const [preset, setPreset] = useState(() => readPreset(owner, today));
  const [view, setView] = useState<View>(
    () => initial?.view ?? preset ?? { ...defaults, mode: readMode(owner) },
  );
  const calendar = canSwitch
    ? (view.calendar ?? globalCalendar)
    : globalCalendar;
  const currentPreset = parsePreset(
    JSON.stringify({ ...view, calendar }),
    today,
  );
  const isSaved =
    !!preset && JSON.stringify(currentPreset) === JSON.stringify(preset);
  function savePreset(clear = false) {
    const next = clear ? undefined : currentPreset;
    if ((!next && !clear) || !storePreset(owner, next)) return false;
    setPreset(next);
    return true;
  }
  const pending = useRef(false);
  function applyPreset() {
    if (!preset) return;
    pending.current = true;
    setView(preset);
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
        ? async (signal: AbortSignal) => ({
            ...(await fetchReport(
              dates.range,
              dates.previous,
              id,
              currency,
              signal,
            )),
            dates,
            filters: view.filters,
          })
        : null,
    [enabled, id, dates, currency, view.filters],
  );
  const scheduling = useCallback(
    () =>
      enabled
        ? (signal: AbortSignal) => fetchSchedule(today, id, signal)
        : null,
    [enabled, id, today],
  );
  const version = [platform, refresh, revision].join("/");
  const data = useReportRequest(request, version, owner + ":" + currency),
    schedule = useReportRequest(scheduling, version);
  const start = useRef(0);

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
  }, [request, version]);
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
    version,
    savePreset,
    applyPreset,
    preset,
    isSaved,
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
