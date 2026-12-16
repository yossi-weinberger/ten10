// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rules = vi.hoisted(() => ({
  listUserRules: vi.fn(),
  disableUserRule: vi.fn(),
  enableUserRule: vi.fn(),
  deleteUserRule: vi.fn(),
}));
const events = vi.hoisted(() => ({
  trackAssistantRuleDisabled: vi.fn(),
  trackAssistantRuleEnabled: vi.fn(),
  trackAssistantRuleDeleted: vi.fn(),
}));

vi.mock("@/lib/ai/user-rules", () => rules);
vi.mock("@/lib/analytics/assistantSettingsEvents", () => events);
vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) => (options?.name ? `${key}:${options.name}` : key),
    i18n: { language: "he", dir: () => "rtl" },
  }),
}));

import { AssistantSettingsView } from "./AssistantSettingsView";

const active = { id: "rule-1", name: "acme", type: "recognized-expense" as const, status: "active" as const };
const disabled = { id: "rule-2", name: "charity", type: "non_tithe_donation" as const, status: "disabled" as const };

describe("AssistantSettingsView rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rules.listUserRules.mockResolvedValue([active, disabled]);
    rules.disableUserRule.mockResolvedValue(true);
    rules.enableUserRule.mockResolvedValue(true);
    rules.deleteUserRule.mockResolvedValue(true);
  });
  afterEach(cleanup);

  it("lists active and disabled rules with a status dot and a text label", async () => {
    const { container } = render(<AssistantSettingsView />);
    expect(await screen.findByText(/acme/)).toBeInTheDocument();
    expect(screen.getByText(/charity/)).toBeInTheDocument();

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("aiIntake.assistantSettings.statusActive")).toBeInTheDocument();
    expect(within(items[1]).getByText("aiIntake.assistantSettings.statusDisabled")).toBeInTheDocument();
    const dots = container.querySelectorAll("[data-status]");
    expect(dots[0]).toHaveAttribute("data-status", "active");
    expect(dots[0].className).toContain("bg-green-600");
    expect(dots[1]).toHaveAttribute("data-status", "disabled");
    expect(dots[1].className).toContain("bg-red-600");

    expect(within(items[0]).getByRole("button", { name: "aiIntake.assistantSettings.disable" })).toBeInTheDocument();
    expect(within(items[1]).getByRole("button", { name: "aiIntake.assistantSettings.enable" })).toBeInTheDocument();
  });

  it("shows the empty state when there are no rules", async () => {
    rules.listUserRules.mockResolvedValue([]);
    render(<AssistantSettingsView />);
    expect(await screen.findByText("aiIntake.assistantSettings.empty")).toBeInTheDocument();
  });

  it("disables an active rule, turns the button into Enable, and tracks the event by id", async () => {
    const user = userEvent.setup();
    render(<AssistantSettingsView />);
    await user.click(await screen.findByRole("button", { name: "aiIntake.assistantSettings.disable" }));

    expect(rules.disableUserRule).toHaveBeenCalledWith("acme", "recognized-expense");
    const item = screen.getAllByRole("listitem")[0];
    await waitFor(() =>
      expect(within(item).getByRole("button", { name: "aiIntake.assistantSettings.enable" })).toBeInTheDocument(),
    );
    expect(within(item).getByText("aiIntake.assistantSettings.statusDisabled")).toBeInTheDocument();
    expect(events.trackAssistantRuleDisabled).toHaveBeenCalledWith("rule-1");
  });

  it("enables a disabled rule by id and tracks the event", async () => {
    const user = userEvent.setup();
    render(<AssistantSettingsView />);
    await user.click(await screen.findByRole("button", { name: "aiIntake.assistantSettings.enable" }));

    expect(rules.enableUserRule).toHaveBeenCalledWith("rule-2");
    const item = screen.getAllByRole("listitem")[1];
    await waitFor(() =>
      expect(within(item).getByRole("button", { name: "aiIntake.assistantSettings.disable" })).toBeInTheDocument(),
    );
    expect(events.trackAssistantRuleEnabled).toHaveBeenCalledWith("rule-2");
  });

  it("keeps the rule unchanged and reports the failure when enabling fails", async () => {
    rules.enableUserRule.mockResolvedValue(false);
    const user = userEvent.setup();
    render(<AssistantSettingsView />);
    await user.click(await screen.findByRole("button", { name: "aiIntake.assistantSettings.enable" }));

    expect(await screen.findByText("aiIntake.assistantSettings.enableFailed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "aiIntake.assistantSettings.enable" })).toBeInTheDocument();
    expect(events.trackAssistantRuleEnabled).not.toHaveBeenCalled();
  });

  it("deletes a rule only after the confirm step and tracks the event", async () => {
    const user = userEvent.setup();
    render(<AssistantSettingsView />);
    await screen.findByText(/acme/);

    await user.click(screen.getAllByRole("button", { name: "aiIntake.assistantSettings.delete" })[0]);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("aiIntake.assistantSettings.deleteDescription:acme")).toBeInTheDocument();
    expect(rules.deleteUserRule).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "aiIntake.assistantSettings.deleteConfirm" }));
    await waitFor(() => expect(rules.deleteUserRule).toHaveBeenCalledWith("rule-1"));
    await waitFor(() => expect(screen.queryByText(/acme/)).not.toBeInTheDocument());
    expect(events.trackAssistantRuleDeleted).toHaveBeenCalledWith("rule-1");
  });

  it("does not delete when the confirm step is cancelled", async () => {
    const user = userEvent.setup();
    render(<AssistantSettingsView />);
    await screen.findByText(/acme/);

    await user.click(screen.getAllByRole("button", { name: "aiIntake.assistantSettings.delete" })[1]);
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "aiIntake.assistantSettings.deleteCancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(rules.deleteUserRule).not.toHaveBeenCalled();
    expect(screen.getByText(/charity/)).toBeInTheDocument();
    expect(events.trackAssistantRuleDeleted).not.toHaveBeenCalled();
  });
});
