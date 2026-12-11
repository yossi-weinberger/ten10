/** Keys in navigation.json `menu`, shown in the mobile top bar. */
export const MOBILE_SCREEN_TITLE_KEYS: Record<string, string> = {
  "/": "home",
  "/add-transaction": "addTransaction",
  "/analytics": "analytics",
  "/transactions-table": "transactionsTable",
  "/transactions-table/recurring-transactions": "recurring",
  "/halacha": "halacha",
  "/settings": "settings",
  "/about": "about",
  "/profile": "profile",
};

/** The title key for a path; the guides pages (/about/guides…) show the About title. */
export function getMobileScreenTitleKey(pathname: string): string | undefined {
  if (pathname.startsWith("/about/guides")) return MOBILE_SCREEN_TITLE_KEYS["/about"];
  return MOBILE_SCREEN_TITLE_KEYS[pathname];
}
