import { vi } from "vitest";

/**
 * Tests never get the real Supabase client.
 *
 * The real `@/lib/supabaseClient` throws at import when VITE_SUPABASE_URL is
 * unset. Local runs read .env, CI has no Supabase env, so a test whose import
 * graph reached the client passed locally and failed CI (#681, #686, #689,
 * #696, #697, #715). This stub is registered for every test file by
 * vitest.config.ts `setupFiles`: importing the client is always safe, and
 * using it fails with a message naming the fix. A test that needs Supabase
 * calls still declares its own `vi.mock("@/lib/supabaseClient", ...)`,
 * which replaces this stub for that file.
 */
export const SUPABASE_CLIENT_GUARD_MESSAGE =
  "This test used the Supabase client without mocking it. " +
  'Add vi.mock("@/lib/supabaseClient", () => ({ supabase: { /* the calls this test needs */ } })) ' +
  "to the test file (see src/test/supabase-client-guard.ts).";

const INTROSPECTION_KEYS = new Set(["then", "toJSON", "asymmetricMatch", "$$typeof", "nodeType"]);

export function createSupabaseClientGuard(): object {
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (typeof property === "symbol" || INTROSPECTION_KEYS.has(property)) {
          return undefined;
        }
        throw new Error(`${SUPABASE_CLIENT_GUARD_MESSAGE} Accessed: supabase.${property}`);
      },
    },
  );
}

vi.mock("@/lib/supabaseClient", () => ({
  supabase: createSupabaseClientGuard(),
  getCachedSession: () => {
    throw new Error(SUPABASE_CLIENT_GUARD_MESSAGE);
  },
  invalidateSessionCache: () => undefined,
}));
