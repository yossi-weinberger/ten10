---
description: "Core project standards, tech stack, and architecture guidelines. Apply to all changes."
alwaysApply: true
---

# Core Project Standards

## 1. Tech Stack

- **Language:** TypeScript (`.ts`, `.tsx`) only. No JavaScript.
- **Frontend:** React 18+ (Functional Components + Hooks), Vite.
- **Desktop:** Tauri v2 (Rust backend in `src-tauri`).
- **UI:** Tailwind CSS + shadcn/ui.
- **State:** Zustand (Global), React Hook Form (Forms), TanStack Router (Routing).
- **Backend/DB:**
  - **Web:** Supabase (PostgreSQL).
  - **Desktop:** SQLite (local).

## Supabase Database Migrations (CRITICAL)

When changing Supabase schema, RPC, cron, or permissions:

1. **File in repo** – Create `supabase/migrations/YYYYMMDDHHMMSS_description.sql` before applying.
2. **Staging is optional** – There is no always-on staging project (former `ngtsnskyupageagcmqdp` was deleted). Recreate staging only when needed; otherwise open a PR carefully (CI `db push` hits production on PR open).
3. **Open PR** – GitHub Action runs `db push` on production (so you can test Vercel preview before merge).
4. **Never** run ad-hoc SQL on production without a migration file in Git.

Full workflow: `llm-instructions/backend/supabase-database-migrations-workflow.md`

## 2. Directory Structure & Naming

- **Components:** `src/components/[Feature]/[Component].tsx` (PascalCase).
- **Pages:** `src/pages/[PageName].tsx` (PascalCase).
- **Hooks:** `src/hooks/use[HookName].ts` (camelCase).
- **Services:** `src/lib/data-layer/[service].service.ts` (camelCase).
- **Rust:** `src-tauri/src/commands/[module].rs` (snake_case).

## 3. Data Layer Architecture (CRITICAL)

- **Separation of Concerns:** UI components **MUST NOT** directly call `supabase` SDK or Tauri `invoke`.
- **Service Layer:** ALL data fetching and mutations must go through `src/lib/data-layer`.
- **Platform Agnostic:** Services in `data-layer` must handle platform detection (`isPlatform.web` / `isPlatform.desktop`) internally or via `platformManager.ts`.

## 4. Coding Conventions

- **Exports:** Use named exports (`export const MyComponent...`) instead of default exports.
- **Types:** Define shared types in `src/types/` or co-located if specific to a component.
- **Async:** Use `async/await` over `.then()`.
- **Imports:** Use absolute imports `@/` where configured.

## 5. Platform Specifics

- Check platform using `PlatformContext` or `isPlatform` helper.
- **Web:** Hosted on Vercel. Auth via Supabase Auth.
- **Desktop:** Offline-first. No auth required. Updates via Tauri/GitHub Releases.

## 6. Rules and What Enforces Them

Mistakes agents repeated in this repo, and the check that now stops each one. Run the
enforcer locally with the same command CI runs. When a reviewer corrects a new repeated
mistake, fix it at the highest level that works (architecture, then types, then a
lint/CI check, then a test) and add a row here. A rule with no enforcer is a judgment
call; drop a row once its mistake can no longer happen.

| Rule | Enforced by | Local command |
|---|---|---|
| Tests never reach the real Supabase client (CI has no Supabase env) | `src/test/supabase-client-guard.ts` via `setupFiles` in `vitest.config.ts`: importing is safe, using it unmocked throws and names the fix | `npm test` |
| Tailwind direction classes are logical (`ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`, `rounded-s`/`-e`, `border-s`/`-e`), also behind `ltr:`/`rtl:` | `scripts/physical-direction-classes.test.ts` (per-file ratchet over `src`) | `npm run test:infra` |
| Every literal `t("...")` key exists in `public/locales/he` and `/en` under the file's namespaces | `scripts/i18n-missing-keys.test.ts` (ratchet; two legacy gaps listed in the test) | `npm run test:infra` |
| Hebrew plural families have `_two`; English has `_one`/`_other` | `scripts/hebrew-plural-forms.test.ts` | `npm run test:infra` |
| `src/types` holds shapes only, no UI copy or `*Labels` maps | `scripts/types-no-ui-copy.test.ts` | `npm run test:infra` |
| AI intake/admin UI and ported primitives have no physical or Tailwind 4 classes | `scripts/ai-primitives-rtl.test.ts` | `npm run test:infra` |
| Scripts that walk `.ts`/`.tsx` trees import `listSourceFiles` (no local readdirSync walker, including renamed copies) | `scripts/list-source-files.test.ts` via `findScriptsWithLocalWalkers` | `npm run test:infra` |
| Tests that need a generic matchMedia stub import `src/test/stub-match-media.ts` (no local `stubMatchMedia`/`stubDesktop` or `Object.defineProperty(window, "matchMedia")`; intentional exceptions are listed in the guard) | `scripts/stub-match-media-guard.test.ts` | `npm run test:infra` |
| Date logic works in UTC and in Asia/Jerusalem | CI matrix `Vitest (UTC)` and `Vitest (Asia/Jerusalem)` | `TZ=UTC npm run test:app`, then `TZ=Asia/Jerusalem npm run test:app` |
| No new TypeScript or ESLint diagnostics | `scripts/diagnostic-ratchet.mjs` | `npm run typecheck`, `npm run lint:ratchet` |
| LTR content inside Hebrew text (emails, timers, amounts with a currency sign) gets `dir="ltr"` | Judgment; QA checks it in Hebrew (#687, #691, #718) | - |

A ratchet's legacy count may only go down. Never raise one to make a change pass: use
the logical class or add the locale key. A justified exception needs Yossi's approval,
recorded next to the entry with the reason and an expiry date.
