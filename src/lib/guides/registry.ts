import type { LucideIcon } from "lucide-react";
import type { HalachaTab } from "./search";
import {
  BotMessageSquare,
  Briefcase,
  FileSpreadsheet,
  Layers,
  Repeat,
  Rocket,
  Scale,
  ShieldCheck,
} from "lucide-react";

/**
 * The in-app guides (About → מדריכים). Text lives in public/locales/{lng}/guides.json under
 * `articles.<slug>`; this file holds what code needs: order, section ids (the `?s=` deep-link
 * targets), which platform a section describes, and the links at the end of an article.
 * The content describes real app behaviour: when the app changes, update the article.
 * Spec: docs/superpowers/specs/2026-12-09-guides-hub-design.md
 */

export const GUIDE_SLUGS = [
  "getting-started",
  "transaction-types",
  "maaser-vs-chomesh",
  "self-employed",
  "standing-orders",
  "import",
  "ai-chat",
  "privacy",
] as const;

export type GuideSlug = (typeof GUIDE_SLUGS)[number];

/** A section shown only on one platform; omitted = both. */
export type GuidePlatform = "web" | "desktop";

export interface GuideSection {
  id: string;
  platform?: GuidePlatform;
  /** Callout style, same as the halacha InfoSection. */
  tone?: "highlight" | "important";
}

export type GuideLink =
  | { id: "add_transaction"; to: "/add-transaction" }
  | { id: "recurring_table"; to: "/transactions-table/recurring-transactions" }
  | { id: "import"; to: "/transactions-table/import" }
  | { id: "settings"; to: "/settings" }
  | { id: "privacy_policy"; to: "/privacy" }
  | { id: "beta_terms"; to: "/beta-terms" }
  | { id: "halacha"; to: "/halacha"; tab: HalachaTab }
  | { id: "start_tour" };

export interface GuideDefinition {
  slug: GuideSlug;
  icon: LucideIcon;
  sections: GuideSection[];
  links: GuideLink[];
  /** "steps": plain sections are numbered in order (a how-to). Toned sections stay callouts. */
  kind?: "steps";
  /** Web only and only for users who can see the AI assistant. */
  requiresAiAssistant?: boolean;
  /** false hides the article everywhere until it is approved; omitted = published. */
  published?: boolean;
}

export const GUIDES: readonly GuideDefinition[] = [
  {
    slug: "getting-started",
    icon: Rocket,
    kind: "steps",
    sections: [
      { id: "opening-balance" },
      { id: "first-transaction" },
      { id: "where-balance" },
      { id: "next-steps", tone: "highlight" },
    ],
    links: [
      { id: "add_transaction", to: "/add-transaction" },
      { id: "start_tour" },
    ],
  },
  {
    slug: "transaction-types",
    icon: Layers,
    sections: [
      // Rendered by TransactionTypesGuide (simulator), not the generic list.
      { id: "income" },
      { id: "exempt-income" },
      { id: "expense" },
      { id: "recognized-expense" },
      { id: "donation" },
      { id: "non-tithe-donation" },
      { id: "initial-balance" },
    ],
    links: [
      { id: "add_transaction", to: "/add-transaction" },
      { id: "halacha", to: "/halacha", tab: "expenses" },
    ],
  },
  {
    slug: "maaser-vs-chomesh",
    icon: Scale,
    // Hidden until the outside halachic review approves it.
    published: false,
    sections: [
      // Below the 10% / 20% calculator (MaaserChomeshGuide).
      { id: "what-is-chomesh" },
      { id: "income" },
      { id: "recognized-expense" },
      { id: "separate-tracking" },
    ],
    links: [
      { id: "settings", to: "/settings" },
      { id: "halacha", to: "/halacha", tab: "chomesh" },
    ],
  },
  {
    slug: "self-employed",
    icon: Briefcase,
    // Hidden until the outside halachic review approves it.
    published: false,
    sections: [
      { id: "record-income" },
      { id: "record-expenses" },
      { id: "example", tone: "highlight" },
    ],
    links: [
      { id: "add_transaction", to: "/add-transaction" },
      { id: "halacha", to: "/halacha", tab: "expenses" },
    ],
  },
  {
    slug: "standing-orders",
    icon: Repeat,
    kind: "steps",
    sections: [
      { id: "create" },
      { id: "when-created-web", platform: "web" },
      { id: "when-created-desktop", platform: "desktop" },
      { id: "manage" },
      { id: "pause", tone: "important" },
    ],
    links: [
      {
        id: "recurring_table",
        to: "/transactions-table/recurring-transactions",
      },
    ],
  },
  {
    slug: "import",
    icon: FileSpreadsheet,
    kind: "steps",
    sections: [
      { id: "files" },
      { id: "template", tone: "highlight" },
      { id: "mapping" },
      { id: "review" },
      { id: "limits", tone: "important" },
    ],
    links: [{ id: "import", to: "/transactions-table/import" }],
  },
  {
    slug: "ai-chat",
    icon: BotMessageSquare,
    requiresAiAssistant: true,
    sections: [
      { id: "open" },
      { id: "record" },
      { id: "questions" },
      { id: "recurring-rules" },
      { id: "confirm", tone: "highlight" },
      { id: "privacy" },
    ],
    links: [{ id: "beta_terms", to: "/beta-terms" }],
  },
  {
    slug: "privacy",
    icon: ShieldCheck,
    sections: [
      { id: "web-storage", platform: "web" },
      { id: "desktop-storage", platform: "desktop" },
      { id: "analytics" },
      { id: "app-lock", platform: "desktop" },
      { id: "your-data" },
    ],
    links: [{ id: "privacy_policy", to: "/privacy" }],
  },
];

export function isGuideSlug(value: unknown): value is GuideSlug {
  return (
    typeof value === "string" &&
    (GUIDE_SLUGS as readonly string[]).includes(value)
  );
}

export function getGuide(slug: GuideSlug): GuideDefinition {
  // GUIDES covers every slug (guides.test.ts checks it).
  return GUIDES.find((guide) => guide.slug === slug)!;
}

/** Published guides, in registry order: the hub, the About tile and the routes use this. */
export const PUBLISHED_GUIDES: readonly GuideDefinition[] = GUIDES.filter(
  (guide) => guide.published !== false,
);

/** A known slug whose article is published. Unpublished slugs count as unknown. */
export function isPublishedGuideSlug(value: unknown): value is GuideSlug {
  return (
    isGuideSlug(value) && PUBLISHED_GUIDES.some((guide) => guide.slug === value)
  );
}

/** Sections the reader on `platform` should see. */
export function visibleSections(
  guide: GuideDefinition,
  platform: string,
): GuideSection[] {
  return guide.sections.filter(
    (section) => !section.platform || section.platform === platform,
  );
}

/** A deep-link target from the transaction form and other screens. */
export interface GuideTarget {
  slug: GuideSlug;
  section?: string;
}

/**
 * Transaction-form flags → their guide section ("?" → "להסבר המלא"). Keyed by the flag's label
 * key in transactions.json; `field` is the analytics id.
 */
export const FLAG_GUIDES: Record<
  string,
  { target: GuideTarget; field: string }
> = {
  "transactionForm.exemptIncome.label": {
    target: { slug: "transaction-types", section: "exempt-income" },
    field: "exempt",
  },
  "transactionForm.chomesh.label": {
    target: { slug: "maaser-vs-chomesh", section: "income" },
    field: "chomesh",
  },
  "transactionForm.recognizedExpense.label": {
    target: { slug: "transaction-types", section: "recognized-expense" },
    field: "recognized",
  },
  "transactionForm.chomeshExpense.label": {
    target: { slug: "maaser-vs-chomesh", section: "recognized-expense" },
    field: "chomesh_expense",
  },
  "transactionForm.chomeshDonation.label": {
    target: { slug: "maaser-vs-chomesh", section: "separate-tracking" },
    field: "chomesh_donation",
  },
  "transactionForm.personalFunds.label": {
    target: { slug: "transaction-types", section: "non-tithe-donation" },
    field: "personal_funds",
  },
  "transactionForm.recurringTransaction.isRecurring": {
    target: { slug: "standing-orders", section: "create" },
    field: "recurring",
  },
};
