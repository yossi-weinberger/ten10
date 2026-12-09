import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const previousMigration = readFileSync(
  "supabase/migrations/20261005120000_add_titheable_income_to_range_stats.sql",
  "utf8",
);
const migration = readFileSync(
  "supabase/migrations/20261209150000_chomesh_amount_income_types_only.sql",
  "utf8",
);

const userId = "11111111-1111-1111-1111-111111111111";
const otherUserId = "22222222-2222-2222-2222-222222222222";

type RangeStats = {
  total_income: number;
  titheable_income: number;
  chomesh_amount: number;
  total_expenses: number;
  total_donations: number;
  non_tithe_donation_amount: number;
};

let db: PGlite;

async function insertTx(
  id: string,
  owner: string,
  type: string,
  amount: number,
  isChomesh: boolean | null,
  date = "2026-12-01",
) {
  await db.query(
    `INSERT INTO public.transactions (id, user_id, date, amount, type, is_chomesh)
     VALUES ($1, $2::uuid, $3::date, $4, $5, $6)`,
    [id, owner, date, amount, type, isChomesh],
  );
}

async function rangeStats(): Promise<RangeStats> {
  const { rows } = await db.query<{ stats: RangeStats | string }>(
    `SELECT public.get_analytics_range_stats('2026-12-01', '2026-12-31') AS stats`,
  );
  const stats = rows[0].stats;
  return typeof stats === "string" ? (JSON.parse(stats) as RangeStats) : stats;
}

async function clearTransactions() {
  await db.exec("DELETE FROM public.transactions");
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE
      AS $$ SELECT '${userId}'::uuid $$;

    CREATE TABLE public.transactions (
      id text PRIMARY KEY,
      user_id uuid NOT NULL,
      date date NOT NULL,
      amount numeric NOT NULL,
      type text NOT NULL,
      is_chomesh boolean
    );
  `);
  await db.exec(previousMigration);
  await db.exec(`
    REVOKE ALL ON FUNCTION public.get_analytics_range_stats(text, text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.get_analytics_range_stats(text, text)
      TO authenticated, service_role;
  `);
}, 60_000);

describe("get_analytics_range_stats chomesh_amount", () => {
  it("reproduces the bug on the previous definition", async () => {
    await clearTransactions();
    await insertTx("income", userId, "income", 3400, true);
    await insertTx("donation", userId, "donation", 180, true);

    const before = await rangeStats();
    expect(Number(before.chomesh_amount)).toBe(3580);
    expect(Number(before.total_income)).toBe(3400);
  });

  describe("after the migration", () => {
    beforeAll(async () => {
      await db.exec(migration);
    });

    it("counts only chomesh income, not donations or recognized expenses", async () => {
      await clearTransactions();
      await insertTx("income", userId, "income", 3400, true);
      await insertTx("donation", userId, "donation", 180, true);
      await insertTx("non-tithe", userId, "non_tithe_donation", 25, true);
      await insertTx("recognized", userId, "recognized-expense", 50, true);
      await insertTx("expense", userId, "expense", 10, true);

      const stats = await rangeStats();
      expect(Number(stats.chomesh_amount)).toBe(3400);
      expect(Number(stats.chomesh_amount)).toBeLessThanOrEqual(
        Number(stats.total_income),
      );
    });

    it("counts chomesh exempt-income and ignores unflagged or NULL rows", async () => {
      await clearTransactions();
      await insertTx("income", userId, "income", 3400, true);
      await insertTx("exempt", userId, "exempt-income", 600, true);
      await insertTx("plain", userId, "income", 1000, false);
      await insertTx("null-flag", userId, "income", 700, null);

      const stats = await rangeStats();
      expect(Number(stats.chomesh_amount)).toBe(4000);
      expect(Number(stats.total_income)).toBe(5700);
    });

    it("leaves every other field and the date and owner filters unchanged", async () => {
      await clearTransactions();
      await insertTx("income", userId, "income", 3400, true);
      await insertTx("exempt", userId, "exempt-income", 600, false);
      await insertTx("expense", userId, "expense", 100, false);
      await insertTx("recognized", userId, "recognized-expense", 50, true);
      await insertTx("donation", userId, "donation", 180, true);
      await insertTx("non-tithe", userId, "non_tithe_donation", 25, false);
      await insertTx("other-user", otherUserId, "income", 9999, true);
      await insertTx("other-month", userId, "income", 8888, true, "2026-11-30");

      const stats = await rangeStats();
      expect(Object.keys(stats).sort()).toEqual([
        "chomesh_amount",
        "non_tithe_donation_amount",
        "titheable_income",
        "total_donations",
        "total_expenses",
        "total_income",
      ]);
      expect(Number(stats.total_income)).toBe(4000);
      expect(Number(stats.titheable_income)).toBe(3400);
      expect(Number(stats.chomesh_amount)).toBe(3400);
      expect(Number(stats.total_expenses)).toBe(150);
      expect(Number(stats.total_donations)).toBe(205);
      expect(Number(stats.non_tithe_donation_amount)).toBe(25);
    });

    it("keeps SECURITY DEFINER, the empty search_path and the existing grants", async () => {
      const { rows } = await db.query<{
        prosecdef: boolean;
        proconfig: string[] | null;
        authenticated_can_execute: boolean;
        service_role_can_execute: boolean;
        anon_can_execute: boolean;
      }>(
        `SELECT p.prosecdef,
                p.proconfig,
                has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
                has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
                has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute
         FROM pg_proc p
         WHERE p.proname = 'get_analytics_range_stats'
           AND p.pronamespace = 'public'::regnamespace`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].prosecdef).toBe(true);
      expect(rows[0].proconfig).toEqual(['search_path=""']);
      expect(rows[0].authenticated_can_execute).toBe(true);
      expect(rows[0].service_role_can_execute).toBe(true);
      expect(rows[0].anon_can_execute).toBe(false);
    });
  });
});
