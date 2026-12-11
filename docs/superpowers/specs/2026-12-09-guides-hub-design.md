# Guides hub inside About (מדריכים) — design v2

Status: approved scope (Yossi, 9 Dec 2026). Supersedes `SPEC-DRAFT.md`. Code read from `main` @ d69b30d.
Every fact in §6 was checked in code; citations are in the research notes of the PR.

## 1. Decisions (Yossi, 9 Dec)
- **All 8 articles**, no scope cut. **All phases**, including videos.
- **English** for articles and videos, but only **after the Hebrew is approved**, to avoid double work. Until then `fallbackLng: "he"` shows Hebrew to English users.
- The AI assistant (נתן) is live → article 7 ships (web only).
- Deep links use **`?s=`**, never `#` (desktop uses `createHashHistory`).
- **No change under `supabase/`.** Reading it to verify behaviour is fine.

## 2. Goal and metric (unchanged)
Day-1 activation and fewer "how do I…" questions. Primary: D1 activation (cohorts are small, so treat it as directional). Leading indicator: `form_help_clicked` / `guide_viewed` → `transaction_created`.

## 3. Routes
- 2026-12-10 (Yossi): About gets a "מדריכים" tile, first of a 2×2 panel grid on wide screens, linking to a dedicated `/about/guides` page. No `?s=guides` on About. Articles are short, practical and plain (a divided list, real-life examples, no card grid / "AI look").
- New flat route `/about/guides/$slug`, `validateSearch` with an optional `s` (section id). Unknown slug → back to `/about/guides`.
- Read search params only through the router (`useSearch`), never `window.location.search` (hash history on desktop).
- The app scrolls inside the App container, not `window`: reset scroll on article open and scroll to `?s=` with `getScrollableParent` / `scrollIntoView`.
- Mobile top-bar title: `/about/guides/*` maps to the About title.
- Auth: unchanged. `/about*` needs login on web; desktop has no gate.

## 4. Components
- `src/lib/guides/registry.ts`: slugs, icon, section ids, per-section platform (`web` / `desktop` / both), CTAs. Text lives in `public/locales/{lng}/guides.json` (lazy namespace).
- The About tile and `GuidesHubPage` (`/about/guides`), `GuideArticle` (shared body, used by the page and the sheet), `GuideArticlePage`.
- `GuideHelpSheet`: the article in a side `Sheet` (desktop width) or `Drawer` (mobile), variant locked while open (ui-component-guidelines §11). Has its own `<Suspense>` because `guides` is lazy. **No navigation from forms**, so a half-filled form is never lost and `add_transaction_form_abandoned` is not fired falsely.
- `FlagToggleButton` gets optional `onHelp` + `helpLabel` (the caller looks the target up in `FLAG_GUIDES`). The tooltip stays a one-liner and gains a "להסבר המלא" button that opens the sheet. Clicking "?" with a mouse or keyboard opens the sheet directly.
- Body text: `FormattedText` (`**bold**`), paragraphs split on blank lines, `• ` lines as lists. No `prose` (typography plugin is not installed).

## 5. Contextual help targets
| Where | Target |
|---|---|
| Type selector label "סוג התנועה" | `transaction-types` |
| "הכנסה פטורה ממעשר?" | `transaction-types?s=exempt-income` |
| "לחשב חומש (20%)?" | `maaser-vs-chomesh?s=income` |
| "הוצאה מוכרת למעשר?" | `transaction-types?s=recognized-expense` |
| "הוצאה מוכרת לחומש?" | `maaser-vs-chomesh?s=recognized-expense` |
| "תרומה מחומש?" | `maaser-vs-chomesh?s=donation` |
| "תרומה שאינה ממעשרות" | `transaction-types?s=non-tithe-donation` |
| "(הוראת קבע) תנועה קבועה" | `standing-orders?s=create` |
| Opening balance modal | `getting-started?s=opening-balance` |
| Import upload step (next to the tour button) | `import` |

## 6. Verified content facts (the articles must match these)
### 6.1 Form and types
- 3 type buttons (הכנסה / הוצאה / תרומה). The other types come from **toggle buttons** under them; opening balance has its own modal.
- Toggles: income — "הכנסה פטורה ממעשר?", "לחשב חומש (20%)?" (not together). Expense — "הוצאה מוכרת למעשר?", "הוצאה מוכרת לחומש?" (not together, both always visible). Donation — "תרומה מחומש?" (**only when "מעקב נפרד אחר יתרת חומש" is on**), "תרומה שאינה ממעשרות" (not together). All types — "(הוראת קבע) תנועה קבועה".
- Category only for income/expense; recipient only for donation; payment method for all.
- Save: toast "התנועה נוספה בהצלחה", the form resets and keeps the type. No success dialog.
- Form on `/add-transaction` (with the balance cards beside it from `md`). Home shows cards, not the form. Each card's "+" opens the form on that type.

### 6.2 Balance (web = desktop)
| 1,000 ₪ | Maaser | Chomesh | Total |
|---|---|---|---|
| Income | +100 | | +100 |
| Income + "לחשב חומש" | +100 | +100 | +200 |
| Exempt income / expense / non-tithe donation | 0 | 0 | 0 |
| "הוצאה מוכרת למעשר" | −100 | | −100 |
| "הוצאה מוכרת לחומש" | −100 | −100 | −200 |
| Donation | −1,000 | | −1,000 |
| Donation + "תרומה מחומש" | | −1,000 | −1,000 |
| Opening balance חוב / זכות | ±amount (chomesh pot if chosen) | | ±amount |
- The balance is all-time; the date-range buttons change only the income/expense/donation cards. Exempt income still counts in "הכנסות", non-tithe donations in "תרומות".
- Split chips "מעשר" / "חומש" show only when the setting is on and the chomesh balance ≠ 0.
- "חישוב אוטומטי של חומש" only pre-checks the chomesh toggle on income.

### 6.3 Opening balance
- Opened from the "+" on "יתרה למעשרות" (Home and Add Transaction) and from Settings → "הגדרות כספים" → "הגדר יתרת פתיחה". The transactions table can only edit an existing one.
- Fields: amount, currency, "חוב"/"זכות" (default חוב), "שייך ל" מעשר/חומש only when the setting is on. Each save **adds a new row**, so two opening balances add up.

### 6.4 Standing orders
- Monthly only (weekly/yearly shown as "בקרוב"). Gregorian or Hebrew calendar, billing day (clamped to month end), optional number of payments, no end date. Saving creates **no transaction now**.
- Web: one run a night (00:00 UTC), catches up missed dates. **Desktop: on each app launch only**, catches up. A past start date creates back-dated transactions.
- Page: transactions table → "הצג הוראות קבע" (not in the sidebar). Row actions "עריכה" / "מחיקה". **Pause = edit → status "מושהה"**; back to "פעיל" creates the missed occurrences. Edits apply to future transactions only; delete keeps transactions already created.

### 6.5 Import
- Transactions table → "ייבוא תנועות", or the banner on Add Transaction. Steps קובץ → עמודות → בדיקה → סיום.
- `.csv`, `.xlsx`, `.xls` (HTML bank exports only), 5 MB, 5,000 rows. The file is read in the browser.
- TEN10 template = CSV with 3 sample rows (UI says "תבנית ריקה" — copy mismatch, see §9).
- Nothing is saved before "שמירת N תנועות" + confirm. Duplicates and possible standing orders are flagged and **not** selected. Foreign-currency rows are rejected. No type column → sign decides.
- 6-step tour, upload step only, saves nothing.

### 6.6 AI assistant "נתן" (web only)
- Opened only from the floating button "שאל את נתן". Beta: needs a plan (every sign-up since 3 Dec gets one) and accepting the beta terms.
- Can: record a transaction from text, a receipt photo/PDF (kept 30 days) or voice; answer data and balance questions; list/create standing orders; save rules ("כללי העוזר" in Settings); find duplicates; quote the halacha page ("לשאלה אישית, פנה לרב").
- **Never saves without "אשר ושמור".** No WhatsApp/Telegram channel. Limits shown only when reached.
- Desktop: never shown → the hub hides article 7 on desktop and for web users without access.

### 6.7 Privacy
- Web: cloud infrastructure providers, some outside Israel (Supabase, Vercel, Cloudflare, AWS for email, Google sign-in, PostHog). Admin access limited to operations, security and support. Financial data is not used for profiling, targeting or marketing. PostHog web only, no financial data; desktop has no tracking.
- **Do not claim:** "we don't sell data" (no such sentence exists), encryption of the web data (not in code), account deletion (does not exist), "no internet" on desktop.
- Desktop: data in a local file, not uploaded; network only for update checks and currency rates; optional app lock (no recovery without password/recovery key); the local file is not encrypted.
- Both: export (table → Excel/PDF/CSV; Settings → JSON backup) and "מחק את כל הנתונים".

### 6.8 Halacha links
`/halacha` tabs: מבוא, כללים ויסודות, שאלות נפוצות, תרומות הנחשבות למעשר, הכנסות החייבות במעשר, הוצאות המוכרות למעשר, חומש. No VAT text exists anywhere → articles say "להתייעץ עם רב". The halacha page has no tab deep link today; this work adds `?tab=` (router search param) that scrolls to the tab with the page's existing scroll function.

## 7. Analytics (web prod only, via `trackProductEvent`, ids only)
`guides_hub_viewed` (no properties), `guide_viewed {guide_slug, section_id?, source: page|form_help}`, `form_help_clicked {field, target_slug, target_section?}`, `guide_cta_clicked {guide_slug, cta}`. (`guide_section_reached` from the draft is dropped: the page scrolls to the `?s=` section itself, so it would repeat `guide_viewed.section_id`.) Phase 2 adds `guide_video_played` / `guide_video_completed {guide_slug, video_id}`. Update `posthog-integration-guide.md`.

## 8. Phases
1. **Hebrew v1:** routes, hub, article page, help sheet, 8 articles, halacha `?tab=`, analytics, docs, tests. → Yossi + institute review (articles 3–4).
2. **English:** `en/guides.json` after Hebrew approval; he/en key-parity test.
3. **Videos** (in `ten10-promo`): getting started, transaction types, self-employed, then the rest; he first, en after approval. Self-hosted MP4 in `public/guides/`, poster + `preload="none"`. Note: `bundle.resources: ["../dist/**/*"]` ships `public/` twice in the desktop installer — decide before adding videos (§10).
4. Release notes at release time (changelog convention), desktop release.

## 9. Discrepancies found (not fixed here; reported)
- Privacy page claims account deletion "דרך ההגדרות" (`privacy.json` dataRetention.item2, userRights.item5) — no such feature.
- Landing FAQ: desktop "ללא חיבור לאינטרנט" is too absolute (updates, rates); web "מוצפנים" is not backed by code.
- Import template is called "תבנית ריקה" but has 3 sample rows. Import tour says suspicious rows are "מסומנות מראש" though they are not selected.
- "X מתוכם עם חומש" on the income card sums every `is_chomesh` row, not just income (web and desktop).
- Docs drift: `server-side-tithe-balance-calculation-guide.md` (old single-number SQL), `transaction-data-model-and-calculations.md:86` (expense chomesh toggle is always visible), `translation-map.md` (`transactions` is not bundled).

## 10. Open questions
1. Videos in the desktop installer: accept double size, or web-only videos (desktop shows the article without video)?
2. Institute review of articles 3–4 before publishing?
