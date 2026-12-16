// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { createRef, useState, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { installDomPolyfills } from "./assistant-test-setup";

const settingsEvents = vi.hoisted(() => ({ trackAssistantSettingsOpened: vi.fn() }));
const rulesApi = vi.hoisted(() => ({ listUserRules: vi.fn() }));

const ai = vi.hoisted(() => ({
  platform: { value: "web" as string },
  classifyIntentFallback: vi.fn(),
  saveTextDraft: vi.fn(),
  undoTextIntake: vi.fn(),
  listActiveUserRules: vi.fn(),
  approveUserRule: vi.fn(),
  listDuplicateCandidates: vi.fn(),
  rankDuplicateCandidates: vi.fn(),
  readReceiptImage: vi.fn(),
  openAiReceipt: vi.fn(),
  loadDuplicateScan: vi.fn(),
  dismissDuplicatePair: vi.fn(),
  readQuestionSlots: vi.fn(),
  markQuestionOutcome: vi.fn(),
  resolveQuestionFilter: vi.fn(),
  sumYearType: vi.fn(),
  loadTitheBalance: vi.fn(),
  loadStandingOrders: vi.fn(),
  transcribeSpeech: vi.fn(),
  refreshAfterIntakeSave: vi.fn(),
  deleteTransaction: vi.fn(),
  createRecurringTransaction: vi.fn(),
  getRecurringTransactionById: vi.fn(),
  updateRecurringTransaction: vi.fn(),
  splitItems: vi.fn(),
}));

const mockSupabaseRpc = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    rpc: mockSupabaseRpc,
  },
}));
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/contexts/PlatformContext", () => ({ usePlatform: () => ({ platform: ai.platform.value }) }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "test-user-id", email: "qa@example.com", user_metadata: { full_name: "QA" } } }),
}));
vi.mock("@/lib/platformManager", () => ({ getPlatform: () => ai.platform.value }));
vi.mock("@/lib/ai/flags", () => ({ isAiIntakeEnabled: () => true, aiCallsAllowed: () => true }));
vi.mock("@/lib/ai/intent-fallback", () => ({ classifyIntentFallback: ai.classifyIntentFallback }));
vi.mock("@/lib/ai/save-text-draft", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/save-text-draft")>();
  return { ...actual, saveTextDraft: ai.saveTextDraft };
});
vi.mock("@/lib/ai/undo-text-intake", () => ({ undoTextIntake: ai.undoTextIntake }));
vi.mock("@/lib/ai/user-rules", () => ({
  listActiveUserRules: ai.listActiveUserRules,
  approveUserRule: ai.approveUserRule,
  listUserRules: rulesApi.listUserRules,
  disableUserRule: vi.fn(),
  enableUserRule: vi.fn(),
  deleteUserRule: vi.fn(),
}));
vi.mock("@/lib/ai/duplicate-candidates", () => ({ listDuplicateCandidates: ai.listDuplicateCandidates }));
vi.mock("@/lib/ai/rank-duplicates", () => ({ rankDuplicateCandidates: ai.rankDuplicateCandidates }));
vi.mock("@/lib/ai/split-items", () => ({ splitItems: ai.splitItems }));
vi.mock("@/lib/ai/read-receipt", () => ({ readReceiptImage: ai.readReceiptImage }));
vi.mock("@/lib/ai/open-receipt", () => ({ openAiReceipt: ai.openAiReceipt }));
vi.mock("@/lib/ai/load-duplicate-scan", () => ({
  loadDuplicateScan: ai.loadDuplicateScan,
  dismissDuplicatePair: ai.dismissDuplicatePair,
}));
vi.mock("@/lib/ai/read-question", () => ({ readQuestionSlots: ai.readQuestionSlots }));
vi.mock("@/lib/ai/assistant-extras", () => ({
  loadTitheBalance: ai.loadTitheBalance,
  loadStandingOrders: ai.loadStandingOrders,
}));
vi.mock("@/lib/ai/sum-year-type", () => ({
  resolveQuestionFilter: ai.resolveQuestionFilter,
  sumYearType: ai.sumYearType,
}));
vi.mock("@/lib/ai/transcribe-speech", () => ({ transcribeSpeech: ai.transcribeSpeech }));
vi.mock("@/lib/ai/refresh-after-intake", () => ({ refreshAfterIntakeSave: ai.refreshAfterIntakeSave }));
vi.mock("@/lib/data-layer/recurringTransactions.service", () => ({
  createRecurringTransaction: ai.createRecurringTransaction,
  getRecurringTransactionById: ai.getRecurringTransactionById,
}));
vi.mock("@/lib/tableTransactions/recurringTable.service", () => ({
  updateRecurringTransaction: ai.updateRecurringTransaction,
}));
vi.mock("@/lib/analytics/productAnalytics", () => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/tableTransactions/recurringTable.store", () => ({
  useRecurringTableStore: { getState: () => ({ fetchRecurring: vi.fn() }) },
}));
vi.mock("@/lib/ai/question-outcome", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/question-outcome")>();
  return { ...actual, markQuestionOutcome: ai.markQuestionOutcome };
});
vi.mock("@/lib/ai/format-data-answer", () => ({
  formatDataAnswer: (input: { measure: string; count: number }) => `answer:${input.measure}:${input.count}`,
}));
vi.mock("@/lib/tableTransactions/tableTransactions.store", () => ({
  useTableTransactionsStore: { getState: () => ({ deleteTransaction: ai.deleteTransaction }) },
}));


vi.mock("@/lib/analytics/assistantSettingsEvents", () => ({
  trackAssistantSettingsOpened: settingsEvents.trackAssistantSettingsOpened,
  trackAssistantRuleDisabled: vi.fn(),
  trackAssistantRuleEnabled: vi.fn(),
  trackAssistantRuleDeleted: vi.fn(),
}));

import { AssistantDrawer, type AssistantDrawerHandle } from "./AssistantDrawer";

const receiveRef = createRef<AssistantDrawerHandle>();

function Harness() {
  const [open, setOpen] = useState(true);
  return (
    <TooltipProvider>
      <AssistantDrawer open={open} onOpenChange={setOpen} receiveRef={receiveRef} />
    </TooltipProvider>
  );
}

describe("AssistantDrawer settings gear", () => {
  beforeEach(() => {
    installDomPolyfills();
    ai.platform.value = "web";
    settingsEvents.trackAssistantSettingsOpened.mockReset();
    mockSupabaseRpc.mockImplementation((name: string) => {
      if (name === "ai_beta_consent_status") {
        return Promise.resolve({ data: { accepted: true, version: "beta-v1", current: "beta-v1" }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });
    ai.listActiveUserRules.mockResolvedValue([]);
    ai.loadTitheBalance.mockResolvedValue(null);
    rulesApi.listUserRules.mockResolvedValue([
      { id: "rule-1", name: "acme", type: "recognized-expense", status: "active" },
    ]);
  });
  afterEach(() => {
    cleanup();
  });

  it("opens the assistant settings from the gear and returns to the chat with Back", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "aiIntake.placeholder" })).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "aiIntake.assistantSettings.openSettings" }));

    expect(await screen.findByTestId("assistant-settings")).toBeInTheDocument();
    expect(screen.getByText("aiIntake.assistantSettings.rulesTitle")).toBeInTheDocument();
    expect(await screen.findByText(/acme/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "aiIntake.placeholder" })).not.toBeInTheDocument();
    expect(settingsEvents.trackAssistantSettingsOpened).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "aiIntake.assistantSettings.backToChat" }));

    await waitFor(() => expect(screen.getByRole("textbox", { name: "aiIntake.placeholder" })).toBeInTheDocument());
    expect(screen.queryByTestId("assistant-settings")).not.toBeInTheDocument();
  });
});
