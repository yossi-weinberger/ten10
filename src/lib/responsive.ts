export const MOBILE_COMPACT_QUERY = "(max-width: 767px), (pointer: coarse) and (max-height: 500px)";

/** Card list versus the desktop table. Narrow windows and short touch screens both use cards. */
export const MOBILE_CARD_QUERY = MOBILE_COMPACT_QUERY;

/** Touch pointer. The swipe gesture and its action strip require this as well as the card layout. */
export const COARSE_POINTER_QUERY = "(pointer: coarse)";

/**
 * Bottom padding while the fixed mobile bulk bar is showing.
 * At 320px the bar wraps and, with the home-indicator inset, covers controls beneath it.
 *
 * Transactions/recurring apply this on the app shell scroller (`[data-app-main-scroll]` in
 * `App.tsx`) via `body[data-mobile-selection-active]`, so any card can scroll clear of the bar.
 * Import review keeps this class on its local list wrapper (own layout; do not change lightly).
 */
export const MOBILE_SELECTION_CLEARANCE =
  "calc(11rem + env(safe-area-inset-bottom))";

export const MOBILE_SELECTION_CLEARANCE_CLASS =
  "max-md:pb-[calc(11rem+env(safe-area-inset-bottom))] mobile-landscape:pb-[calc(11rem+env(safe-area-inset-bottom))]";

/** Shared mobile page nav control (show recurring / back to transactions). */
export const MOBILE_PAGE_NAV_BUTTON_CLASS = "h-11 w-full gap-2";
