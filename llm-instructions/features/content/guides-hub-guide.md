# Guides hub (מדריכים) — how it works

In-app user guides: a tile at the top of About opens `/about/guides` (the list), one page per article, and a help sheet opened from forms. Design and decisions: `docs/superpowers/specs/2026-12-09-guides-hub-design.md`.

## Files
| What | Where |
|---|---|
| Article list, section ids, platform per section, end-of-article links, form flag → section map | `src/lib/guides/registry.ts` |
| Routes and search params (`/about/guides`, `/about/guides/$slug?s=<section>`, `/halacha?tab=`) | `src/lib/guides/search.ts`, `src/routes.ts` |
| Promo film: a small button that opens the film in a dialog (landing hero, guides hub on web). 4 files in `public/videos` (he/en × 16:9/9:16, 720p, ~5MB each, poster jpg), picked by UI language and screen orientation. Re-encode from `ten10-promo/renders/final` when the film changes. A Vite plugin drops `videos/` from the Tauri build (the installer ships `dist` twice) | `src/components/guides/PromoVideoButton.tsx`, `vite.config.ts` |
| Text (lazy namespace `guides`) | `public/locales/he/guides.json` (en after the Hebrew is approved; until then `fallbackLng: "he"`) |
| Tile on About | `src/pages/AboutPage.tsx` (first of the 2×2 panels) |
| Guides list | `src/pages/GuidesHubPage.tsx` |
| Article page | `src/pages/GuideArticlePage.tsx` |
| Article body (shared by page and sheet) | `src/components/guides/GuideArticle.tsx`, `GuideRichText.tsx` |
| Help sheet, and `useGuideHelp()` that opens it | `src/components/guides/GuideHelpSheet.tsx`, `useGuideHelp.tsx` |
| "סוגי התנועות" body: simulator laid out like the add-transaction form (3 type tabs plus an "יתרת פתיחה" tab, the two choices under each tab, amount, golden chomesh toggle → live change in "יתרה למעשרות"), and a 7-type recap list. Numbers come from `accumulateTitheBalance` (client mirror of the server balance), so they follow the app's rules | `src/components/guides/TransactionTypesGuide.tsx` |
| "מעשר או חומש" calculator above its sections: income amount + the form's golden chomesh toggle → balance change split into maaser and chomesh (`accumulateTitheBalance`) | `src/components/guides/MaaserChomeshGuide.tsx` |
| "Book" help button | `src/components/guides/GuideHelpButton.tsx` |
| Tests | `src/lib/guides/guides.test.ts` (registry ↔ JSON, flags, search params) |

## Rules
- **The articles describe real behaviour.** When a feature they describe changes (form flags, balance math, standing orders, import, the assistant, privacy), update the article in the same PR. The facts each article relies on are listed in the spec §6.
- **In-text links:** a body may hold `[label](/path?query)` (app paths only); `GuideRichText` renders a router `Link`. `guides.test.ts` checks each target route. Prefer a link where the text names a screen or another guide.
- **Deep links use `?s=` / `?tab=`, never `#`.** The desktop app runs on hash history. Read params with `useSearch`, never `window.location.search`.
- **Forms never navigate to a guide.** They open the help sheet (`useGuideHelp` / `GuideHelpButton`), so a half-filled form is kept and `add_transaction_form_abandoned` is not fired.
- **No Suspense in forms.** `guides` is lazy: form code uses `useTranslation("guides", { useSuspense: false })` and shows help only when `ready`. The sheet body has its own `<Suspense>`.
- **Platform text:** a section that is true on one platform only gets `platform: "web" | "desktop"` in the registry. The assistant guide (`requiresAiAssistant`) is blocked on desktop and hidden from the hub for web users who cannot see the assistant (its URL still opens: the plan-access cache loads late, so a page gate would bounce real users).
- **Short and practical.** One or two lines of `body`, then optional `examples` (real-life, shown after "לדוגמה:") and `calc` (a worked number). Examples must agree with the halacha pages (`halacha-income`, `halacha-expenses`); when in doubt, point to a rabbi. Signed numbers are isolated as LTR in code, so write `+100 ₪` without LRM marks. Plain sections render as one divided list (no card grid); a `tone` section is a callout. A how-to article (`kind: "steps"` in the registry: getting-started, standing-orders, import) numbers its plain sections in reading order, so step titles carry no "1." and anything that is not a step (a tip, a warning, limits) gets a `tone`.
- **Body format** in `guides.json`: blocks split by a blank line; a block whose lines all start with `• ` is a list; `**bold**` inline. Don't write `-` or `*` lists (the test rejects them).
- Adding a section: add it to the registry and to `guides.json` (the test fails if either is missing). Adding an article: also add a slug to `GUIDE_SLUGS`.

## Status
- Hebrew v1. English after the Hebrew is approved; until then English users see Hebrew (`fallbackLng: "he"`). The English pass covers `guides.json` and `onboarding.json` `checklist.guidesLink` / `success.guidesLink`.
- Videos: phase 2 (spec §8).
