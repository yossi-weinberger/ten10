import { describe, expect, it } from "vitest";
import { decideQuestionFilter } from "./question-filter";

const NO_FILTER = { category: null, description: null, recipient: null };

describe("decideQuestionFilter", () => {
  describe("recipient", () => {
    it("filters to an exact saved recipient", () => {
      expect(
        decideQuestionFilter(
          { recipient: "Keren Or", topic: null },
          { recipients: ["Keren Or", "Keren Or Center"], categories: [] },
        ),
      ).toEqual({ category: null, description: null, recipient: "Keren Or" });
    });

    it("matches a saved recipient ignoring case, spacing, quote marks and hyphens, and returns the saved spelling", () => {
      expect(
        decideQuestionFilter(
          { recipient: "  keren  or ", topic: null },
          { recipients: [" Keren Or "], categories: [] },
        ),
      ).toEqual({ category: null, description: null, recipient: "Keren Or" });
      expect(
        decideQuestionFilter(
          { recipient: 'בית הכנסת "אור"', topic: null },
          { recipients: ["בית הכנסת אור"], categories: [] },
        ),
      ).toEqual({ category: null, description: null, recipient: "בית הכנסת אור" });
      expect(
        decideQuestionFilter(
          { recipient: "בן-דוד", topic: null },
          { recipients: ["בן דוד"], categories: [] },
        ),
      ).toEqual({ category: null, description: null, recipient: "בן דוד" });
    });

    it("reports an unknown recipient as missing, with at most three containing names as suggestions", () => {
      expect(
        decideQuestionFilter(
          { recipient: "Keren", topic: null },
          {
            recipients: ["Keren Or", "Keren Hayesod", "Keren Kayemet", "Keren Ami", "Other Fund"],
            categories: [],
          },
        ),
      ).toEqual({
        missing: "recipient",
        name: "Keren",
        suggestions: ["Keren Or", "Keren Hayesod", "Keren Kayemet"],
      });
    });

    it("suggests names after dropping a leading lamed or to prefix", () => {
      expect(
        decideQuestionFilter(
          { recipient: "לקרן אור", topic: null },
          { recipients: ["קרן אור הצלה", "Other Fund"], categories: [] },
        ),
      ).toEqual({ missing: "recipient", name: "לקרן אור", suggestions: ["קרן אור הצלה"] });
      expect(
        decideQuestionFilter(
          { recipient: "to Keren", topic: null },
          { recipients: ["Keren Or"], categories: [] },
        ),
      ).toEqual({ missing: "recipient", name: "to Keren", suggestions: ["Keren Or"] });
    });

    it("reports an unknown recipient with no suggestions when nothing contains it", () => {
      expect(
        decideQuestionFilter(
          { recipient: "Nobody", topic: null },
          { recipients: ["Keren Or"], categories: [] },
        ),
      ).toEqual({ missing: "recipient", name: "Nobody", suggestions: [] });
    });

    it("falls back to a description search for an unknown recipient when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: "Keren", topic: null },
          { recipients: ["Keren Or"], categories: [] },
          true,
        ),
      ).toEqual({ category: null, description: "Keren", recipient: null });
    });

    it("keeps the saved recipient match when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: "keren or", topic: null },
          { recipients: ["Keren Or"], categories: [] },
          true,
        ),
      ).toEqual({ category: null, description: null, recipient: "Keren Or" });
    });

    it("does not match a one-character saved recipient", () => {
      expect(
        decideQuestionFilter({ recipient: "a", topic: null }, { recipients: ["a"], categories: [] }),
      ).toEqual({ missing: "recipient", name: "a", suggestions: [] });
    });

    it("uses the recipient and ignores the topic when both are set", () => {
      expect(
        decideQuestionFilter(
          { recipient: "Keren Or", topic: "food" },
          { recipients: ["Keren Or"], categories: ["food"] },
        ),
      ).toEqual({ category: null, description: null, recipient: "Keren Or" });
      expect(
        decideQuestionFilter(
          { recipient: "Nobody", topic: "food" },
          { recipients: ["Keren Or"], categories: ["food"] },
        ),
      ).toEqual({ missing: "recipient", name: "Nobody", suggestions: [] });
    });

    it("treats an empty recipient as absent and falls through to the topic", () => {
      expect(
        decideQuestionFilter(
          { recipient: "", topic: "food" },
          { recipients: [], categories: ["food"] },
        ),
      ).toEqual({ category: "food", description: null, recipient: null });
    });
  });

  describe("topic", () => {
    it("filters to a category that matches the topic exactly", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "food" },
          { recipients: [], categories: ["food", "housing"] },
        ),
      ).toEqual({ category: "food", description: null, recipient: null });
    });

    it("matches a category through its Hebrew label, a spoken alias and case or spacing", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "מזון" },
          { recipients: [], categories: ["food"] },
        ),
      ).toEqual({ category: "food", description: null, recipient: null });
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "אוכל" },
          { recipients: [], categories: ["food"] },
        ),
      ).toEqual({ category: "food", description: null, recipient: null });
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "Gym " },
          { recipients: [], categories: ["gym"] },
        ),
      ).toEqual({ category: "gym", description: null, recipient: null });
    });

    it("keeps the category match when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "food" },
          { recipients: [], categories: ["food"] },
          true,
        ),
      ).toEqual({ category: "food", description: null, recipient: null });
    });

    it("reports an unknown topic as a missing category, with containing names as suggestions", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "ביטוח" },
          { recipients: [], categories: ["ביטוח רכב", "ביטוח דירה", "food"] },
        ),
      ).toEqual({
        missing: "category",
        name: "ביטוח",
        suggestions: ["ביטוח רכב", "ביטוח דירה"],
      });
    });

    it("falls back to a description search for an unknown topic when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "ביטוח" },
          { recipients: [], categories: ["food"] },
          true,
        ),
      ).toEqual({ category: null, description: "ביטוח", recipient: null });
    });

    it("does not match a one-character topic to a one-character category", () => {
      expect(
        decideQuestionFilter({ recipient: null, topic: "x" }, { recipients: [], categories: ["x"] }),
      ).toEqual({ missing: "category", name: "x", suggestions: [] });
    });
  });

  describe("no recipient and no topic", () => {
    it("returns empty filters when neither is set", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: null },
          { recipients: ["Keren Or"], categories: ["food"] },
        ),
      ).toEqual(NO_FILTER);
    });

    it("returns empty filters when neither is set, even when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter({ recipient: null, topic: null }, { recipients: [], categories: [] }, true),
      ).toEqual(NO_FILTER);
    });

    it("treats an empty topic as no topic", () => {
      expect(
        decideQuestionFilter({ recipient: null, topic: "" }, { recipients: [], categories: ["food"] }),
      ).toEqual(NO_FILTER);
    });
  });
  describe("whitespace-only names", () => {
    it("reports a whitespace-only recipient as a missing recipient, not as no name", () => {
      expect(
        decideQuestionFilter(
          { recipient: "   ", topic: null },
          { recipients: ["Keren Or"], categories: [] },
        ),
      ).toEqual({ missing: "recipient", name: "   ", suggestions: [] });
    });

    it("reports a whitespace-only recipient as missing even when a topic is set", () => {
      expect(
        decideQuestionFilter(
          { recipient: " ", topic: "food" },
          { recipients: [], categories: ["food"] },
        ),
      ).toEqual({ missing: "recipient", name: " ", suggestions: [] });
    });

    it("uses the description fallback for a whitespace-only recipient when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: "   ", topic: null },
          { recipients: ["Keren Or"], categories: [] },
          true,
        ),
      ).toEqual({ category: null, description: "   ", recipient: null });
    });

    it("reports a whitespace-only topic as a missing category, not as no name", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "   " },
          { recipients: [], categories: ["food"] },
        ),
      ).toEqual({ missing: "category", name: "   ", suggestions: [] });
    });

    it("uses the description fallback for a whitespace-only topic when searchDescriptions is on", () => {
      expect(
        decideQuestionFilter(
          { recipient: null, topic: "   " },
          { recipients: [], categories: ["food"] },
          true,
        ),
      ).toEqual({ category: null, description: "   ", recipient: null });
    });
  });
});
