// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCalendarPreview } from "@/lib/calendar/calendar-preview";
import { useDisplayDate } from "@/lib/calendar/use-display-date";
import { useDonationStore } from "@/lib/store";

const i18nLanguage = { current: "en" };

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      get language() {
        return i18nLanguage.current;
      },
    },
  }),
}));

function setDisplayPreferences(options: {
  calendarType: "gregorian" | "hebrew";
  showSecondaryDate: boolean;
}) {
  useDonationStore.setState({
    settings: {
      ...useDonationStore.getState().settings,
      calendarType: options.calendarType,
      showSecondaryDate: options.showSecondaryDate,
    },
  });
}

describe("useDisplayDate", () => {
  beforeEach(() => {
    i18nLanguage.current = "en";
    useCalendarPreview.setState({ preview: null });
    setDisplayPreferences({
      calendarType: "gregorian",
      showSecondaryDate: false,
    });
  });

  afterEach(() => {
    useCalendarPreview.setState({ preview: null });
    setDisplayPreferences({
      calendarType: "gregorian",
      showSecondaryDate: false,
    });
    i18nLanguage.current = "en";
  });

  it("formats a Gregorian numeric primary date from saved preferences", () => {
    const { result } = renderHook(() => useDisplayDate());

    expect(result.current("2026-09-12")).toEqual({ primary: "12/09/2026" });
    expect(result.current("2026-09-12", "short")).toEqual({
      primary: "12/09/26",
    });
  });

  it("formats Hebrew primary dates for English and Hebrew locales", () => {
    setDisplayPreferences({
      calendarType: "hebrew",
      showSecondaryDate: false,
    });

    i18nLanguage.current = "en";
    const { result: enResult, rerender } = renderHook(() => useDisplayDate());
    expect(enResult.current("2026-09-12", "long")).toEqual({
      primary: "א׳ Tishri תשפ״ז",
    });

    i18nLanguage.current = "he";
    rerender();
    expect(enResult.current("2026-09-12", "long")).toEqual({
      primary: "א׳ בתשרי תשפ״ז",
    });
  });

  it("treats he-* locale tags as Hebrew calendar language", () => {
    setDisplayPreferences({
      calendarType: "hebrew",
      showSecondaryDate: false,
    });
    i18nLanguage.current = "he-IL";

    const { result } = renderHook(() => useDisplayDate());
    expect(result.current("2026-09-12", "long")).toEqual({
      primary: "א׳ בתשרי תשפ״ז",
    });
  });

  it("adds a Hebrew secondary date when showSecondaryDate is enabled", () => {
    setDisplayPreferences({
      calendarType: "gregorian",
      showSecondaryDate: true,
    });

    const { result } = renderHook(() => useDisplayDate());
    expect(result.current("2026-09-12")).toEqual({
      primary: "12/09/2026",
      secondary: "א׳ Tishri תשפ״ז",
    });
  });

  it("adds a Gregorian secondary date when Hebrew is primary", () => {
    setDisplayPreferences({
      calendarType: "hebrew",
      showSecondaryDate: true,
    });

    const { result } = renderHook(() => useDisplayDate());
    expect(result.current("2027-02-10", "long")).toEqual({
      primary: "ג׳ Adar I תשפ״ז",
      secondary: "10/02/2027",
    });
  });

  it("follows the session calendar preview without mutating saved settings", () => {
    setDisplayPreferences({
      calendarType: "gregorian",
      showSecondaryDate: false,
    });
    const { result } = renderHook(() => useDisplayDate());

    expect(result.current("2026-09-12")).toEqual({ primary: "12/09/2026" });

    act(() => {
      useCalendarPreview.getState().setPreview("hebrew");
    });

    expect(result.current("2026-09-12", "long")).toEqual({
      primary: "א׳ Tishri תשפ״ז",
    });
    expect(useDonationStore.getState().settings.calendarType).toBe("gregorian");

    act(() => {
      useCalendarPreview.getState().clearPreview();
    });

    expect(result.current("2026-09-12")).toEqual({ primary: "12/09/2026" });
  });

  it("defaults style to numeric when the caller omits it", () => {
    const { result } = renderHook(() => useDisplayDate());
    expect(result.current("2026-09-12")).toEqual(
      result.current("2026-09-12", "numeric"),
    );
  });

  it.each(["", "not-a-date", "2026-13-01"] as const)(
    "preserves empty or malformed caller values: %s",
    (isoDate) => {
      setDisplayPreferences({
        calendarType: "hebrew",
        showSecondaryDate: true,
      });
      const { result } = renderHook(() => useDisplayDate());
      expect(result.current(isoDate, "long")).toEqual({ primary: isoDate });
    },
  );

  it("keeps leap-day and Hebrew new-year ISO calendar dates stable across local midnight", () => {
    // These are civil ISO dates; formatting must not shift with process TZ.
    const fixtures = [
      {
        isoDate: "2024-02-29",
        gregorian: { primary: "29/02/2024" },
        hebrewLongEn: { primary: "כ׳ Adar I תשפ״ד" },
      },
      {
        // 1 Tishri 5787 — day of Rosh Hashanah / Hebrew year boundary
        isoDate: "2026-09-12",
        gregorian: { primary: "12/09/2026" },
        hebrewLongEn: { primary: "א׳ Tishri תשפ״ז" },
      },
      {
        // Israel spring DST transition weekend in 2026 (Friday before change)
        isoDate: "2026-03-27",
        gregorian: { primary: "27/03/2026" },
        hebrewLongEn: { primary: "ט׳ Nisan תשפ״ו" },
      },
      {
        // Israel autumn DST transition weekend in 2026 (Friday before change)
        isoDate: "2026-10-23",
        gregorian: { primary: "23/10/2026" },
        hebrewLongEn: { primary: "י״ב Heshvan תשפ״ז" },
      },
    ] as const;

    for (const fixture of fixtures) {
      setDisplayPreferences({
        calendarType: "gregorian",
        showSecondaryDate: false,
      });
      i18nLanguage.current = "en";
      const { result: gregorianResult, unmount: unmountGregorian } = renderHook(
        () => useDisplayDate(),
      );
      expect(gregorianResult.current(fixture.isoDate)).toEqual(
        fixture.gregorian,
      );
      unmountGregorian();

      setDisplayPreferences({
        calendarType: "hebrew",
        showSecondaryDate: false,
      });
      const { result: hebrewResult, unmount: unmountHebrew } = renderHook(() =>
        useDisplayDate(),
      );
      expect(hebrewResult.current(fixture.isoDate, "long")).toEqual(
        fixture.hebrewLongEn,
      );
      unmountHebrew();
    }
  });

  it("reacts when showSecondaryDate flips on after mount", () => {
    setDisplayPreferences({
      calendarType: "gregorian",
      showSecondaryDate: false,
    });
    const { result } = renderHook(() => useDisplayDate());
    expect(result.current("2026-09-12")).toEqual({ primary: "12/09/2026" });

    act(() => {
      setDisplayPreferences({
        calendarType: "gregorian",
        showSecondaryDate: true,
      });
    });

    expect(result.current("2026-09-12")).toEqual({
      primary: "12/09/2026",
      secondary: "א׳ Tishri תשפ״ז",
    });
  });
});
