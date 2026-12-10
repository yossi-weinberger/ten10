/**
 * Search params for the guides deep links. Read them through the router (useSearch), never
 * window.location.search: the desktop app uses hash history, where the query sits after the #.
 */

/** Halacha page tabs (`/halacha?tab=`), same values as HalachaPageWithVerticalTabs. */
export const HALACHA_TABS = [
  "introduction",
  "principles",
  "faq",
  "tithes",
  "income",
  "expenses",
  "chomesh",
] as const;
export type HalachaTab = (typeof HALACHA_TABS)[number];

export interface GuideSearch {
  /** A section id from the guides registry. Unknown ids are ignored by the page. */
  s?: string;
}

export interface HalachaSearch {
  tab?: HalachaTab;
}

const SECTION_ID = /^[a-z0-9-]{1,40}$/;

export function validateGuideSearch(search: Record<string, unknown>): GuideSearch {
  return typeof search.s === "string" && SECTION_ID.test(search.s) ? { s: search.s } : {};
}

export function validateHalachaSearch(search: Record<string, unknown>): HalachaSearch {
  return (HALACHA_TABS as readonly unknown[]).includes(search.tab)
    ? { tab: search.tab as HalachaTab }
    : {};
}
