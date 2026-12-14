import { lazy, Suspense } from "react";

/**
 * True only in the Vite dev server or a Vercel preview build that sets
 * VITE_VERCEL_ENV=preview. Both values are compile-time constants, so a
 * production or Tauri build tree-shakes the Agentation import.
 */
const isAgentationEnabled =
  import.meta.env.DEV || import.meta.env.VITE_VERCEL_ENV === "preview";

const Agentation = isAgentationEnabled
  ? lazy(() =>
      import("agentation").then((module) => ({ default: module.Agentation })),
    )
  : null;

/** Client-only copy-paste toolbar. No MCP endpoint, webhook, or callbacks. */
export function DevAgentation() {
  if (!Agentation) return null;
  return (
    <Suspense fallback={null}>
      <Agentation />
    </Suspense>
  );
}
