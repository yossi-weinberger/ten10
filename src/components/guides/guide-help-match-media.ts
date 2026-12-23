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

export type GuideHelpMatchMediaOptions =
  | {
      /**
       * focus.test / mouseclick.test: OpeningBalanceModal uses min-width:768px.
       * `true` → desktop sheet; `false` → the nested mobile-modal stub from #780
       * (nothing matches, including max-width).
       */
      desktop: boolean;
    }
  | {
      /**
       * fallback.test: always mobile width; `touch` also matches pointer:coarse /
       * hover:none so the flag "?" opens as a tap tooltip.
       */
      touch: boolean;
    };

/**
 * Shared matchMedia stub for GuideHelpSheet tests (#780 duplicated this in
 * fallback + focus; mouseclick had the desktop half as stubDesktop).
 */
export function stubMatchMedia(options: GuideHelpMatchMediaOptions): void {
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
