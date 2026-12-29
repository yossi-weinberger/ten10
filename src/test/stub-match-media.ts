import { vi } from "vitest";

type MatchMediaStub = {
  matches: boolean;
  media: string;
  onchange: null;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  addListener: ReturnType<typeof vi.fn>;
  removeListener: ReturnType<typeof vi.fn>;
  dispatchEvent: ReturnType<typeof vi.fn>;
};

function mediaStub(matches: boolean, query: string): MatchMediaStub {
  return {
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };
}

export type StubMatchMediaOptions =
  | {
      /**
       * OpeningBalanceModal / sheet layout uses min-width:768px.
       * `true` → desktop sheet; `false` → nothing matches (including max-width).
       * Also the always-false stub some components need for TooltipProvider.
       */
      desktop: boolean;
    }
  | {
      /**
       * Always matches max-width:767px (mobile width). `touch` also matches
       * pointer:coarse / hover:none so tap tooltips and hold-navigation engage.
       */
      touch: boolean;
    };

/**
 * Shared matchMedia stub for jsdom tests (#780 duplicated this across
 * GuideHelpSheet tests; HomeFeedbackCard later inlined Object.defineProperty).
 * SupportPayLink keeps a local stub (SUMIT off-limits + different touch queries).
 */
export function stubMatchMedia(options: StubMatchMediaOptions): void {
  if ("desktop" in options) {
    const { desktop } = options;
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) =>
        mediaStub(desktop ? !query.includes("max-width: 767px") : false, query),
      ),
    );
    return;
  }

  const { touch } = options;
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) =>
      mediaStub(
        query.includes("max-width: 767px") ||
          (touch &&
            (query.includes("pointer: coarse") ||
              query.includes("hover: none"))),
        query,
      ),
    ),
  );
}
