// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  getLoadedSelectionSnapshot,
  getLoadedSelectionState,
  pruneSelectionStateToLoadedIds,
  pruneSelectionToLoadedIds,
  toggleAllLoadedIds,
  toggleSelectedId,
  useLoadedRowSelection,
} from "./useLoadedRowSelection";

describe("toggleSelectedId", () => {
  it("adds a missing id without mutating the previous set", () => {
    const previous = new Set(["row-a"]);
    const next = toggleSelectedId(previous, "row-b");

    expect([...previous]).toEqual(["row-a"]);
    expect([...next].sort()).toEqual(["row-a", "row-b"]);
  });

  it("removes an existing id without mutating the previous set", () => {
    const previous = new Set(["row-a", "row-b"]);
    const next = toggleSelectedId(previous, "row-a");

    expect([...previous].sort()).toEqual(["row-a", "row-b"]);
    expect([...next]).toEqual(["row-b"]);
  });
});

describe("toggleAllLoadedIds", () => {
  it("selects every loaded id when any are unselected", () => {
    expect([
      ...toggleAllLoadedIds(new Set(["stale"]), ["row-1", "row-2"]),
    ]).toEqual(["row-1", "row-2"]);
  });

  it("clears every loaded id when all loaded ids are already selected", () => {
    expect([
      ...toggleAllLoadedIds(
        new Set(["stale", "row-1", "row-2"]),
        ["row-1", "row-2"],
      ),
    ]).toEqual([]);
  });

  it("returns an empty set when there are no loaded ids", () => {
    expect([...toggleAllLoadedIds(new Set(["stale"]), [])]).toEqual([]);
  });
});

describe("pruneSelectionToLoadedIds", () => {
  it("keeps only ids present in the loaded list", () => {
    expect([
      ...pruneSelectionToLoadedIds(
        new Set(["row-1", "stale", "row-2"]),
        ["row-2", "row-1"],
      ),
    ].sort()).toEqual(["row-1", "row-2"]);
  });

  it("returns an empty set when nothing overlaps", () => {
    expect([
      ...pruneSelectionToLoadedIds(new Set(["gone"]), ["row-1"]),
    ]).toEqual([]);
  });
});

describe("pruneSelectionStateToLoadedIds", () => {
  it("returns the same set reference when pruning is a no-op", () => {
    const selectedIds = new Set(["row-1"]);

    expect(pruneSelectionStateToLoadedIds(selectedIds, ["row-1", "row-2"])).toBe(
      selectedIds,
    );
  });

  it("returns a new pruned set when unloaded ids are present", () => {
    const selectedIds = new Set(["row-1", "stale"]);
    const pruned = pruneSelectionStateToLoadedIds(selectedIds, ["row-1"]);

    expect(pruned).not.toBe(selectedIds);
    expect([...pruned]).toEqual(["row-1"]);
  });
});

describe("getLoadedSelectionState", () => {
  it("reports unchecked for empty selection or empty loaded rows", () => {
    expect(getLoadedSelectionState(new Set(), [])).toEqual({
      checked: false,
      selectedLoadedCount: 0,
      loadedCount: 0,
    });
    expect(getLoadedSelectionState(new Set(["row-1"]), [])).toEqual({
      checked: false,
      selectedLoadedCount: 0,
      loadedCount: 0,
    });
    expect(getLoadedSelectionState(new Set(), ["row-1"])).toEqual({
      checked: false,
      selectedLoadedCount: 0,
      loadedCount: 1,
    });
  });

  it("reports checked when every loaded id is selected", () => {
    expect(
      getLoadedSelectionState(new Set(["row-1", "row-2"]), ["row-1", "row-2"]),
    ).toEqual({
      checked: true,
      selectedLoadedCount: 2,
      loadedCount: 2,
    });
  });

  it("reports indeterminate when only some loaded ids are selected", () => {
    expect(
      getLoadedSelectionState(new Set(["row-1"]), ["row-1", "row-2"]),
    ).toEqual({
      checked: "indeterminate",
      selectedLoadedCount: 1,
      loadedCount: 2,
    });
  });
});

describe("getLoadedSelectionSnapshot", () => {
  it("prunes selected ids before computing checked state", () => {
    const snapshot = getLoadedSelectionSnapshot(
      new Set(["row-1", "stale"]),
      ["row-1", "row-2"],
    );

    expect([...snapshot.selectedIds]).toEqual(["row-1"]);
    expect(snapshot).toMatchObject({
      checked: "indeterminate",
      selectedLoadedCount: 1,
      loadedCount: 2,
    });
  });

  it("does not resurrect a pruned id when it later reappears in loaded ids", () => {
    const initial = getLoadedSelectionSnapshot(new Set(["row-1"]), ["row-1"]);
    const afterRemove = getLoadedSelectionSnapshot(initial.selectedIds, []);
    const afterReturn = getLoadedSelectionSnapshot(afterRemove.selectedIds, [
      "row-1",
    ]);

    expect([...afterRemove.selectedIds]).toEqual([]);
    expect([...afterReturn.selectedIds]).toEqual([]);
    expect(afterReturn.checked).toBe(false);
  });
});

describe("useLoadedRowSelection", () => {
  it("starts with an empty unchecked selection", () => {
    const { result } = renderHook(() =>
      useLoadedRowSelection(["row-1", "row-2"]),
    );

    expect([...result.current.selectedIds]).toEqual([]);
    expect(result.current.selectedCount).toBe(0);
    expect(result.current.selectedLoadedCount).toBe(0);
    expect(result.current.loadedCount).toBe(2);
    expect(result.current.checked).toBe(false);
  });

  it("toggles individual loaded ids and updates checked state", () => {
    const { result } = renderHook(() =>
      useLoadedRowSelection(["row-1", "row-2"]),
    );

    act(() => {
      result.current.toggle("row-1");
    });

    expect([...result.current.selectedIds]).toEqual(["row-1"]);
    expect(result.current.selectedCount).toBe(1);
    expect(result.current.selectedLoadedCount).toBe(1);
    expect(result.current.checked).toBe("indeterminate");

    act(() => {
      result.current.toggle("row-2");
    });

    expect([...result.current.selectedIds].sort()).toEqual(["row-1", "row-2"]);
    expect(result.current.checked).toBe(true);

    act(() => {
      result.current.toggle("row-1");
    });

    expect([...result.current.selectedIds]).toEqual(["row-2"]);
    expect(result.current.checked).toBe("indeterminate");
  });

  it("ignores toggle for an id that is not currently loaded", () => {
    const { result } = renderHook(() => useLoadedRowSelection(["row-1"]));

    act(() => {
      result.current.toggle("row-1");
      result.current.toggle("not-loaded");
    });

    expect([...result.current.selectedIds]).toEqual(["row-1"]);
    expect(result.current.checked).toBe(true);
  });

  it("selects all loaded ids, then clears them on a second toggleAllLoaded", () => {
    const { result } = renderHook(() =>
      useLoadedRowSelection(["row-1", "row-2", "row-3"]),
    );

    act(() => {
      result.current.toggle("row-1");
      result.current.toggleAllLoaded();
    });

    expect([...result.current.selectedIds].sort()).toEqual([
      "row-1",
      "row-2",
      "row-3",
    ]);
    expect(result.current.checked).toBe(true);

    act(() => {
      result.current.toggleAllLoaded();
    });

    expect([...result.current.selectedIds]).toEqual([]);
    expect(result.current.checked).toBe(false);
  });

  it("clears the selection and is a no-op when already empty", () => {
    const { result } = renderHook(() =>
      useLoadedRowSelection(["row-1", "row-2"]),
    );

    act(() => {
      result.current.toggle("row-1");
      result.current.clear();
    });

    expect([...result.current.selectedIds]).toEqual([]);
    expect(result.current.selectedCount).toBe(0);

    const emptyIds = result.current.selectedIds;

    act(() => {
      result.current.clear();
    });

    expect(result.current.selectedIds).toBe(emptyIds);
  });

  it("prunes selection when loaded rows shrink", () => {
    const { result, rerender } = renderHook(
      ({ loadedIds }) => useLoadedRowSelection(loadedIds),
      { initialProps: { loadedIds: ["row-1", "row-2", "row-3"] } },
    );

    act(() => {
      result.current.toggleAllLoaded();
    });

    expect([...result.current.selectedIds].sort()).toEqual([
      "row-1",
      "row-2",
      "row-3",
    ]);

    rerender({ loadedIds: ["row-2"] });

    expect([...result.current.selectedIds]).toEqual(["row-2"]);
    expect(result.current.selectedLoadedCount).toBe(1);
    expect(result.current.loadedCount).toBe(1);
    expect(result.current.checked).toBe(true);
  });

  it("does not resurrect pruned ids when they return to the loaded list", () => {
    const { result, rerender } = renderHook(
      ({ loadedIds }) => useLoadedRowSelection(loadedIds),
      { initialProps: { loadedIds: ["row-1", "row-2"] } },
    );

    act(() => {
      result.current.toggle("row-1");
    });

    rerender({ loadedIds: ["row-2"] });
    expect([...result.current.selectedIds]).toEqual([]);

    rerender({ loadedIds: ["row-1", "row-2"] });
    expect([...result.current.selectedIds]).toEqual([]);
    expect(result.current.checked).toBe(false);
  });

  it("handles an empty loaded list without selecting anything", () => {
    const { result } = renderHook(() => useLoadedRowSelection([]));

    act(() => {
      result.current.toggleAllLoaded();
      result.current.toggle("row-1");
    });

    expect([...result.current.selectedIds]).toEqual([]);
    expect(result.current.loadedCount).toBe(0);
    expect(result.current.checked).toBe(false);
  });
});
