// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantThread } from "./AssistantThread";

vi.mock("@/lib/supabaseClient", () => ({ supabase: {} }));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        "aiIntake.suggestions.transaction": "הוצאה חדשה",
        "aiIntake.suggestions.recurring": "תשלום חוזר",
        "aiIntake.suggestions.receipt": "קבלה",
        "aiIntake.suggestions.question": "שאלה",
        "aiIntake.suggestions.balance": "מאזן",
        "aiIntake.suggestions.inspiration": "השראה",
        "aiIntake.suggestions.halacha": "הלכה",
        "aiIntake.suggestions.voice": "הקלטה",
        "aiIntake.suggestions.rule": "כלל",
        "aiIntake.greeting.morning": "בוקר טוב",
        "aiIntake.emptyDescription": "איך אוכל לעזור?",
      };
      return translations[key] || key;
    },
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

const handlers = {
  onChooseIntent: vi.fn(),
  onChooseType: vi.fn(),
  onChooseSpecial: vi.fn(),
  onChooseFamily: vi.fn(),
  onSearchDescriptions: vi.fn(),
  onChooseSavedName: vi.fn(),
  onAllInPeriod: vi.fn(),
  onChooseRule: vi.fn(),
  onApproveRule: vi.fn(),
  onOpenReceipt: vi.fn(),
  onDateChange: vi.fn(),
  onDescriptionChange: vi.fn(),
  onAmountChange: vi.fn(),
  onSave: vi.fn(),
  onChomeshChange: vi.fn(),
  onTypeChange: vi.fn(),
  onRecurringChange: vi.fn(),
  onSaveRecurring: vi.fn(),
  onDismissRecurring: vi.fn(),
  onCancelRecurring: vi.fn(),
  onSplitChange: vi.fn(),
  onSaveSplit: vi.fn(),
  onUndoSplit: vi.fn(),
  onUndo: vi.fn(),
  onAskDelete: vi.fn(),
  onConfirmDelete: vi.fn(),
  onCancelDelete: vi.fn(),
  onDismissPair: vi.fn(),
  onRabbiSent: vi.fn(),
  onRabbiDismiss: vi.fn(),
  onAskRabbiFromHalacha: vi.fn(),
  onAnotherInspiration: vi.fn(),
  saving: false,
  undoing: false,
  checkingDuplicates: false,
  questionCalendar: "hebrew" as const,
};

describe("AssistantThread", () => {
  afterEach(() => cleanup());

  it("renders transcribing skeleton after user voice bubble", () => {
    const { container } = render(
      <AssistantThread
        history={[
          {
            id: "old-turn",
            user: { kind: "text", text: "כמה תרמתי השנה?" },
            blocks: [{ kind: "dataAnswer", reply: {
              status: "ready",
              year: 2024,
              month: null,
              measure: "sum",
              type: "donation",
              paymentMethod: null,
              recipient: null,
              category: null,
              from: "2024-01-01",
              to: "2024-12-31",
              total: 20496.8,
              count: 5,
              currency: "ILS",
            }}],
          },
        ]}
        active={{ kind: "voice", text: "" }}
        activeBlocks={[{ kind: "thinking", phase: "voice" }]}
        interactiveActive={false}
        onSuggestion={vi.fn()}
        handlers={handlers}
      />
    );

    // The first child of the log is the opening intro, which stays as the first message.
    const turns = container.querySelectorAll('[role="log"] > div:not([data-slot="assistant-intro"])');
    expect(turns.length).toBeGreaterThanOrEqual(2);

    const oldTurnMessages = Array.from(turns[0]?.querySelectorAll('[data-slot="message"]') ?? []);
    expect(oldTurnMessages.length).toBe(2);
    expect(oldTurnMessages[0]?.textContent).toContain("כמה תרמתי השנה?");

    const newTurnMessages = Array.from(turns[1]?.querySelectorAll('[data-slot="message"]') ?? []);
    expect(newTurnMessages.length).toBe(2);
    
    const userMessage = newTurnMessages[0];
    const assistantMessage = newTurnMessages[1];
    
    expect(userMessage).toBeDefined();
    expect(userMessage?.getAttribute('data-align')).toBe('end');
    
    expect(assistantMessage).toBeDefined();
    const skeleton = assistantMessage?.querySelector('[role="status"]');
    expect(skeleton).not.toBeNull();
  });

  it("clicking each non-receipt chip sends its own text", async () => {
    const user = userEvent.setup();
    const onSuggestion = vi.fn();
    const { getByText } = render(
      <AssistantThread
        history={[]}
        active={null}
        activeBlocks={[]}
        interactiveActive={false}
        onSuggestion={onSuggestion}
        handlers={handlers}
      />
    );

    // Click each non-receipt chip and verify it sends its own text
    const chips = [
      { label: "הוצאה חדשה", text: "הוצאה חדשה" },
      { label: "תשלום חוזר", text: "תשלום חוזר" },
      { label: "שאלה", text: "שאלה" },
      { label: "הלכה", text: "הלכה" },
      { label: "כלל", text: "כלל" },
    ];

    for (const chip of chips) {
      onSuggestion.mockClear();
      const button = getByText(chip.label);
      await user.click(button);
      expect(onSuggestion).toHaveBeenCalledOnce();
      expect(onSuggestion).toHaveBeenCalledWith(chip.text);
    }
  });

  it("clicking the receipt chip does not call onSuggestion", async () => {
    const user = userEvent.setup();
    const onSuggestion = vi.fn();
    const onReceipt = vi.fn();
    const { getByText } = render(
      <AssistantThread
        history={[]}
        active={null}
        activeBlocks={[]}
        interactiveActive={false}
        onSuggestion={onSuggestion}
        onReceipt={onReceipt}
        handlers={handlers}
      />
    );

    const receiptButton = getByText("קבלה");
    await user.click(receiptButton);
    expect(onSuggestion).not.toHaveBeenCalled();
  });

  it("clicking the voice chip triggers recording", async () => {
    const user = userEvent.setup();
    const onSuggestion = vi.fn();
    const onVoice = vi.fn();
    
    render(
      <AssistantThread
        history={[]}
        active={null}
        activeBlocks={[]}
        interactiveActive={false}
        onSuggestion={onSuggestion}
        onVoice={onVoice}
        handlers={handlers}
      />
    );

    // Click voice chip and verify it calls onVoice
    await user.click(screen.getByRole("button", { name: /הקלטה/ }));
    expect(onVoice).toHaveBeenCalledTimes(1);
    expect(onSuggestion).not.toHaveBeenCalled();
  });

  describe("chat bubbles", () => {
    const base = {
      history: [],
      active: null,
      activeBlocks: [],
      interactiveActive: true,
      onSuggestion: vi.fn(),
      handlers,
    };
    const bubbleOf = (el: Element | null) => el?.closest('[data-slot="bubble"]') ?? null;

    it("puts the opening intro inside an assistant bubble on the start side", () => {
      const { container } = render(<AssistantThread {...base} opening={{ name: null, line: "aiIntake.openingBalance" }} />);
      const intro = screen.getByText("aiIntake.openingBalance");
      const bubble = bubbleOf(intro);
      expect(bubble).not.toBeNull();
      expect(bubble).toHaveAttribute("data-speaker", "assistant");
      expect(bubble).toHaveAttribute("data-align", "start");
      expect(bubble).toHaveAttribute("data-variant", "outline");
      expect(bubbleOf(container.querySelector('[data-slot="empty-title"]'))).toBe(bubble);
    });

    it("shows the user message and an assistant text reply as bubbles on opposite sides with different colours", () => {
      render(
        <AssistantThread
          {...base}
          active={{ kind: "text", text: "שילמתי ₪1,250" }}
          activeBlocks={[{ kind: "status", status: "saved" }]}
          interactiveActive={false}
        />
      );
      const user = bubbleOf(screen.getByText("שילמתי ₪1,250"));
      expect(user).toHaveAttribute("data-speaker", "user");
      expect(user).toHaveAttribute("data-align", "end");
      expect(user).toHaveAttribute("data-variant", "default");
      expect(user?.querySelector('[data-slot="bubble-content"]')).toHaveAttribute("dir", "auto");

      const reply = bubbleOf(screen.getByText("aiIntake.saved"));
      expect(reply).toHaveAttribute("data-speaker", "assistant");
      expect(reply).toHaveAttribute("data-align", "start");
      expect(reply).not.toHaveAttribute("data-variant", user?.getAttribute("data-variant") ?? "");
      expect(reply?.querySelector('[data-slot="bubble-content"]')).toHaveAttribute("dir", "auto");
    });

    it("wraps a question with chips in an assistant bubble", () => {
      render(
        <AssistantThread
          {...base}
          active={{ kind: "text", text: "משהו" }}
          activeBlocks={[{ kind: "askIntent" }]}
        />
      );
      expect(bubbleOf(screen.getByText("aiIntake.askIntent"))).toHaveAttribute("data-speaker", "assistant");
    });

    it("does not leave an empty bubble when an earlier chip question is now history", () => {
      const { container } = render(
        <AssistantThread
          {...base}
          history={[{ id: "old", user: { kind: "text", text: "משהו" }, blocks: [{ kind: "askIntent" }] }]}
          active={{ kind: "text", text: "שאלה" }}
          activeBlocks={[{ kind: "askAmount" }]}
        />
      );
      // The opening intro is an assistant bubble too; only the replies are counted here.
      const bubbles = [...container.querySelectorAll('[data-speaker="assistant"]')].filter((b) => !b.closest('[data-slot="assistant-intro"]'));
      expect(bubbles).toHaveLength(1);
      expect(bubbles[0]?.textContent).toContain("aiIntake.askAmount");
      expect(bubbles.every((b) => (b.textContent ?? "").trim().length > 0)).toBe(true);
    });

    it("leaves card replies unwrapped", () => {
      const { container } = render(
        <AssistantThread
          {...base}
          history={[
            {
              id: "card-turn",
              user: { kind: "text", text: "כמה תרמתי השנה?" },
              blocks: [{ kind: "dataAnswer", reply: {
                status: "ready",
                year: 2024,
                month: null,
                measure: "sum",
                type: "donation",
                paymentMethod: null,
                recipient: null,
                category: null,
                from: "2024-01-01",
                to: "2024-12-31",
                total: 20496.8,
                count: 5,
                currency: "ILS",
              }}],
            },
          ]}
        />
      );
      const card = container.querySelector('.bg-card.rounded-lg');
      expect(card).not.toBeNull();
      expect(bubbleOf(card)).toBeNull();
      // Only the user's own message is a bubble in this turn.
      // The opening intro is an assistant bubble too; the card reply itself adds none.
      expect([...container.querySelectorAll('[data-speaker="assistant"]')].filter((b) => !b.closest('[data-slot="assistant-intro"]'))).toHaveLength(0);
    });

    it("leaves the thinking indicator unwrapped", () => {
      const { container } = render(
        <AssistantThread
          {...base}
          active={{ kind: "text", text: "שאלה" }}
          activeBlocks={[{ kind: "thinking", phase: "reading" }]}
        />
      );
      expect(bubbleOf(container.querySelector('[role="status"]'))).toBeNull();
    });
    it.each(["rtl", "ltr"] as const)("pins the user bubble to the physical right and assistant bubbles to the physical left (%s)", (dir) => {
      document.documentElement.dir = dir;
      try {
        const { container } = render(
          <AssistantThread
            {...base}
            active={{ kind: "text", text: "שילמתי ₪1,250" }}
            activeBlocks={[{ kind: "status", status: "saved" }]}
            interactiveActive={false}
          />
        );
        const user = container.querySelector('[data-speaker="user"]');
        const reply = container.querySelector('[data-speaker="assistant"]');
        expect(user).toHaveClass("ltr:ml-auto");
        expect(user).not.toHaveClass("ltr:mr-auto");
        expect(reply).toHaveClass("ltr:mr-auto");
        expect(reply).not.toHaveClass("ltr:ml-auto");
      } finally {
        document.documentElement.dir = "";
      }
    });

    it("places the opening intro after the suggestion chips, on the physical left", () => {
      const { container } = render(<AssistantThread {...base} opening={{ name: null, line: "aiIntake.openingBalance" }} />);
      const intro = container.querySelector('[data-slot="assistant-intro"]');
      const chips = screen.getByText("הוצאה חדשה").closest("button")?.parentElement?.parentElement;
      expect(intro).not.toBeNull();
      expect(chips).not.toBeNull();
      // chips precede the intro in document order
      expect(chips!.compareDocumentPosition(intro!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(intro).toHaveAttribute("dir", "ltr");
      expect(bubbleOf(screen.getByText("aiIntake.openingBalance"))).toHaveClass("ltr:mr-auto");
      // the chips block is pushed to the bottom together with the intro
      expect(chips).toHaveClass("mt-auto");
    });

    it.each(["rtl", "ltr"] as const)("keeps the assistant avatar on the physical left, beside the assistant bubbles (%s)", (dir) => {
      document.documentElement.dir = dir;
      try {
        const { container } = render(
          <AssistantThread
            {...base}
            active={{ kind: "text", text: "שאלה" }}
            activeBlocks={[{ kind: "status", status: "saved" }]}
            interactiveActive={false}
          />
        );
        const avatar = container.querySelector('[data-slot="message-avatar"]');
        expect(avatar).not.toBeNull();
        const row = avatar!.closest('[data-slot="message"]')!;
        // In RTL the row is reversed so the first child (the avatar) lands on the physical left; in LTR the normal order already does.
        expect(row).toHaveClass("rtl:flex-row-reverse");
        expect(row.firstElementChild).toBe(avatar);
        expect(row).toHaveAttribute("data-align", "start");
      } finally {
        document.documentElement.dir = "";
      }
    });

    it("keeps the opening intro as the first item of the thread after a message is sent", () => {
      const { container } = render(
        <AssistantThread
          {...base}
          opening={{ name: null, line: "aiIntake.openingBalance" }}
          active={{ kind: "text", text: "כמה תרמתי החודש?" }}
          activeBlocks={[{ kind: "status", status: "saved" }]}
          interactiveActive={false}
        />
      );
      const log = container.querySelector('[role="log"]')!;
      const intro = log.querySelector('[data-slot="assistant-intro"]');
      expect(intro).not.toBeNull();
      expect(log.firstElementChild).toBe(intro);
      expect(bubbleOf(screen.getByText("aiIntake.openingBalance"))).toHaveAttribute("data-speaker", "assistant");
      const user = bubbleOf(screen.getByText("כמה תרמתי החודש?"));
      expect(intro!.compareDocumentPosition(user!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });
});
