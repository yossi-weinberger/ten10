import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditMissingKeys, findMissingKeys, loadLocaleTrees, type LocaleTrees } from "./i18n-missing-keys";

/**
 * Literal keys that were already missing when this check landed (2026-12-15).
 * Counts may only go down. Both are real bugs that show a raw key today:
 * - NotificationSettingsCard: settings "notifications.comingSoon" (only financial.comingSoon exists)
 * - ProfilePage: auth "profile.security.updateError"
 * Fixing them needs Hebrew and English copy, which is a product call.
 */
const LEGACY_MISSING_KEYS: Record<string, number> = {
  "src/components/settings/NotificationSettingsCard.tsx": 1,
  "src/pages/ProfilePage.tsx": 1,
};

const keysOf = (source: string, trees: LocaleTrees) =>
  findMissingKeys(source, trees).map((miss) => `${miss.key}:${miss.missingIn.join("+")}`);

describe("t() keys exist in he and en locales", () => {
  const trees = loadLocaleTrees();

  it("no file in src uses a literal key missing from public/locales/he or /en", () => {
    const problems: string[] = [];
    const audit = auditMissingKeys();
    for (const [file, missing] of Object.entries(audit)) {
      const allowed = LEGACY_MISSING_KEYS[file] ?? 0;
      if (missing.length > allowed) {
        const detail = missing
          .map((miss) => `${miss.line}:${miss.key} (ns ${miss.namespaces.join("|")}, missing in ${miss.missingIn.join("+")})`)
          .join(", ");
        problems.push(
          `${file}: ${detail}. Add the key to public/locales/he and /en, or fix the namespace ` +
            `(useTranslation([...]) or "ns:key"); see scripts/i18n-missing-keys.ts.`,
        );
      }
    }
    for (const [file, allowed] of Object.entries(LEGACY_MISSING_KEYS)) {
      const count = audit[file]?.length ?? 0;
      if (count < allowed) {
        problems.push(`${file} now has ${count} missing keys; lower LEGACY_MISSING_KEYS from ${allowed} to ${count}.`);
      }
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("fails on the #707 BetaTermsDialog namespace mistake (before 019bd5b38)", () => {
    // Historical lines: "aiIntake" is not a namespace; the keys live under navigation:aiIntake.betaTerms.*
    const source = `
  const { t, i18n } = useTranslation(["aiIntake", "navigation"]);
      toast.success(t("betaTerms.acceptSuccess"));
            <DialogTitle>{t("betaTerms.title")}</DialogTitle>
`;
    expect(keysOf(source, trees)).toEqual(["betaTerms.acceptSuccess:he+en", "betaTerms.title:he+en"]);
  });

  it("fails on the #705 AdminUserPlans keys missing from admin.json (before 04f9dd229)", () => {
    const withoutStatusKeys = structuredClone(trees);
    for (const locale of ["he", "en"]) {
      const userPlans = (withoutStatusKeys[`${locale}/admin`].ai as Record<string, Record<string, unknown>>).userPlans;
      delete userPlans.status;
      delete userPlans.active;
      delete userPlans.inactive;
    }
    const source = readFileSync("src/components/admin/AdminUserPlans.tsx", "utf8");
    expect(keysOf(source, withoutStatusKeys)).toEqual(
      expect.arrayContaining(["ai.userPlans.status:he+en"]),
    );
    expect(keysOf(source, trees)).toEqual([]);
  });

  it("checks ns: prefixes, ns options, plural families and one-locale gaps", () => {
    const fake: LocaleTrees = {
      "he/common": { a: { one_one: "x", one_two: "x", one_other: "x" }, onlyHe: "x" },
      "en/common": { a: { one_one: "x", one_other: "x" } },
      "he/admin": { b: "x" },
      "en/admin": { b: "x" },
    };
    const source = `
  const { t } = useTranslation();
  t("a.one", { count: 2 });
  t("admin:b");
  t("b", { ns: "admin" });
  t("onlyHe");
  t("b");
  t(\`dynamic.\${key}\`);
`;
    expect(keysOf(source, fake)).toEqual(["onlyHe:en", "b:he+en"]);
  });
});
