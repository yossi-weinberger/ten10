import { describe, expect, it } from "vitest";
import { getCachedSession, supabase } from "@/lib/supabaseClient";
import { SUPABASE_CLIENT_GUARD_MESSAGE } from "./supabase-client-guard";

describe("Supabase client guard (vitest setupFiles)", () => {
  it("lets a test import the client without Supabase env vars", () => {
    expect(supabase).toBeDefined();
  });

  it("fails a test that uses the client without mocking it, naming the fix", () => {
    expect(() => supabase.from("transactions")).toThrow(SUPABASE_CLIENT_GUARD_MESSAGE);
    expect(() => supabase.auth).toThrow("Accessed: supabase.auth");
    expect(() => getCachedSession()).toThrow(SUPABASE_CLIENT_GUARD_MESSAGE);
  });
});
