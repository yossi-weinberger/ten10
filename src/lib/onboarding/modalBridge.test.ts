// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ONBOARDING_BLOCKING_MODAL_EVENT,
  notifyOnboardingBlockingModal,
  subscribeOnboardingBlockingModal,
} from "./modalBridge";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("onboarding modal bridge", () => {
  it("exposes a stable custom event name", () => {
    expect(ONBOARDING_BLOCKING_MODAL_EVENT).toBe(
      "ten10:onboarding-blocking-modal",
    );
  });

  it("notifies subscribers when a blocking modal opens or closes", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOnboardingBlockingModal(listener);

    notifyOnboardingBlockingModal(true);
    notifyOnboardingBlockingModal(false);

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, true);
    expect(listener).toHaveBeenNthCalledWith(2, false);

    unsubscribe();
  });

  it("stops delivering events after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOnboardingBlockingModal(listener);

    notifyOnboardingBlockingModal(true);
    unsubscribe();
    notifyOnboardingBlockingModal(false);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(true);
  });

  it("ignores events that are missing a boolean isOpen detail", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOnboardingBlockingModal(listener);

    window.dispatchEvent(
      new CustomEvent(ONBOARDING_BLOCKING_MODAL_EVENT, {
        detail: { isOpen: "yes" },
      }),
    );
    window.dispatchEvent(
      new CustomEvent(ONBOARDING_BLOCKING_MODAL_EVENT, { detail: {} }),
    );
    window.dispatchEvent(new CustomEvent(ONBOARDING_BLOCKING_MODAL_EVENT));

    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("supports multiple independent subscribers", () => {
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = subscribeOnboardingBlockingModal(first);
    const unsubscribeSecond = subscribeOnboardingBlockingModal(second);

    notifyOnboardingBlockingModal(true);

    expect(first).toHaveBeenCalledWith(true);
    expect(second).toHaveBeenCalledWith(true);

    unsubscribeFirst();
    notifyOnboardingBlockingModal(false);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenNthCalledWith(2, false);

    unsubscribeSecond();
  });

  it("dispatches the expected CustomEvent payload", () => {
    const spy = vi.fn();
    window.addEventListener(ONBOARDING_BLOCKING_MODAL_EVENT, spy);

    notifyOnboardingBlockingModal(true);

    expect(spy).toHaveBeenCalledTimes(1);
    const event = spy.mock.calls[0][0] as CustomEvent<{ isOpen: boolean }>;
    expect(event).toBeInstanceOf(CustomEvent);
    expect(event.type).toBe(ONBOARDING_BLOCKING_MODAL_EVENT);
    expect(event.detail).toEqual({ isOpen: true });

    window.removeEventListener(ONBOARDING_BLOCKING_MODAL_EVENT, spy);
  });
});
