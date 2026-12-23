// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  useCalendarPreview,
  useEffectiveCalendarType,
} from "@/lib/calendar/calendar-preview";
import { useDonationStore } from "@/lib/store";

function setSavedCalendarType(calendarType: "gregorian" | "hebrew") {
  useDonationStore.setState({
    settings: {
      ...useDonationStore.getState().settings,
      calendarType,
    },
  });
}

describe("useCalendarPreview", () => {
  beforeEach(() => {
    useCalendarPreview.setState({ preview: null });
    setSavedCalendarType("gregorian");
  });

  afterEach(() => {
    useCalendarPreview.setState({ preview: null });
  });

  it("starts with a null session preview", () => {
    expect(useCalendarPreview.getState().preview).toBeNull();
  });

  it("stores a temporary calendar preview without touching saved settings", () => {
    const savedBefore = useDonationStore.getState().settings.calendarType;

    act(() => {
      useCalendarPreview.getState().setPreview("hebrew");
    });

    expect(useCalendarPreview.getState().preview).toBe("hebrew");
    expect(useDonationStore.getState().settings.calendarType).toBe(savedBefore);
  });

  it("overwrites an existing preview and clears it back to null", () => {
    act(() => {
      useCalendarPreview.getState().setPreview("hebrew");
      useCalendarPreview.getState().setPreview("gregorian");
    });
    expect(useCalendarPreview.getState().preview).toBe("gregorian");

    act(() => {
      useCalendarPreview.getState().clearPreview();
    });
    expect(useCalendarPreview.getState().preview).toBeNull();
  });

  it("exposes setPreview and clearPreview through the zustand selector API", () => {
    const { result: previewResult } = renderHook(() =>
      useCalendarPreview((state) => state.preview),
    );
    const { result: setPreviewResult } = renderHook(() =>
      useCalendarPreview((state) => state.setPreview),
    );
    const { result: clearPreviewResult } = renderHook(() =>
      useCalendarPreview((state) => state.clearPreview),
    );

    expect(previewResult.current).toBeNull();

    act(() => {
      setPreviewResult.current("hebrew");
    });
    expect(previewResult.current).toBe("hebrew");

    act(() => {
      clearPreviewResult.current();
    });
    expect(previewResult.current).toBeNull();
  });
});

describe("useEffectiveCalendarType", () => {
  beforeEach(() => {
    useCalendarPreview.setState({ preview: null });
    setSavedCalendarType("gregorian");
  });

  afterEach(() => {
    useCalendarPreview.setState({ preview: null });
    setSavedCalendarType("gregorian");
  });

  it("returns the saved Gregorian calendar when no preview is set", () => {
    const { result } = renderHook(() => useEffectiveCalendarType());
    expect(result.current).toBe("gregorian");
  });

  it("returns the saved Hebrew calendar when no preview is set", () => {
    setSavedCalendarType("hebrew");
    const { result } = renderHook(() => useEffectiveCalendarType());
    expect(result.current).toBe("hebrew");
  });

  it("prefers a session preview over the saved calendar type", () => {
    setSavedCalendarType("gregorian");
    const { result } = renderHook(() => useEffectiveCalendarType());

    act(() => {
      useCalendarPreview.getState().setPreview("hebrew");
    });
    expect(result.current).toBe("hebrew");

    act(() => {
      useCalendarPreview.getState().setPreview("gregorian");
    });
    expect(result.current).toBe("gregorian");
  });

  it("falls back to the saved calendar after the preview is cleared", () => {
    setSavedCalendarType("hebrew");
    const { result } = renderHook(() => useEffectiveCalendarType());

    act(() => {
      useCalendarPreview.getState().setPreview("gregorian");
    });
    expect(result.current).toBe("gregorian");

    act(() => {
      useCalendarPreview.getState().clearPreview();
    });
    expect(result.current).toBe("hebrew");
    expect(useDonationStore.getState().settings.calendarType).toBe("hebrew");
  });

  it("tracks live updates to the saved calendar while preview stays null", () => {
    const { result } = renderHook(() => useEffectiveCalendarType());
    expect(result.current).toBe("gregorian");

    act(() => {
      setSavedCalendarType("hebrew");
    });
    expect(result.current).toBe("hebrew");
  });
});
