// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DriveStep } from "driver.js";
import type { StepId } from "./types";

type DriverConfig = {
  steps: DriveStep[];
  onNextClick?: () => void;
  onPrevClick?: () => void;
  onCloseClick?: () => void;
  onDoneClick?: () => void;
  onHighlightStarted?: (
    element: Element | undefined,
    step: DriveStep,
    opts: { index: number },
  ) => void;
  onHighlighted?: (element: Element | undefined, step: DriveStep) => void;
  onDestroyStarted?: () => void;
  onPopoverRender?: (popover: { wrapper: HTMLElement }) => void;
  popoverClass?: string;
  nextBtnText?: string;
  prevBtnText?: string;
  doneBtnText?: string;
  progressText?: string;
};

type MockDriver = {
  isActive: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  drive: ReturnType<typeof vi.fn>;
  moveNext: ReturnType<typeof vi.fn>;
  movePrevious: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  refresh: ReturnType<typeof vi.fn>;
  getActiveStep: ReturnType<typeof vi.fn>;
};

const {
  driverMock,
  loggerWarn,
  notifyUploadNext,
  notifyMappingNext,
  notifyWizardScreen,
  registerTourRefresh,
  subscribeImportReached,
  getImportReachedHandler,
  setImportReachedHandler,
} = vi.hoisted(() => {
  let importReachedHandler: ((step: "mapping" | "review") => void) | null =
    null;

  return {
    driverMock: vi.fn(),
    loggerWarn: vi.fn(),
    notifyUploadNext: vi.fn(),
    notifyMappingNext: vi.fn(),
    notifyWizardScreen: vi.fn(),
    registerTourRefresh: vi.fn(),
    subscribeImportReached: vi.fn(),
    getImportReachedHandler: () => importReachedHandler,
    setImportReachedHandler: (
      handler: ((step: "mapping" | "review") => void) | null,
    ) => {
      importReachedHandler = handler;
    },
  };
});

vi.mock("driver.js", () => ({
  driver: driverMock,
}));

vi.mock("driver.js/dist/driver.css", () => ({}));

vi.mock("@/lib/logger", () => ({
  logger: { log: vi.fn(), warn: loggerWarn, error: vi.fn() },
}));

vi.mock("./importWizardBridge", () => ({
  importWizardScreenForStep: (stepId: string | undefined) => {
    if (!stepId?.startsWith("import-")) return null;
    if (
      stepId === "import-intro" ||
      stepId === "import-steps" ||
      stepId === "import-upload"
    ) {
      return "upload";
    }
    if (stepId === "import-mapping") return "mapping";
    return null;
  },
  notifyOnboardingImportMappingNext: notifyMappingNext,
  notifyOnboardingImportUploadNext: notifyUploadNext,
  notifyOnboardingImportWizardScreen: notifyWizardScreen,
  registerOnboardingTourRefresh: registerTourRefresh,
  subscribeOnboardingImportReached: (
    handler: (step: "mapping" | "review") => void,
  ) => {
    setImportReachedHandler(handler);
    subscribeImportReached(handler);
    return () => {
      if (getImportReachedHandler() === handler) {
        setImportReachedHandler(null);
      }
    };
  },
}));

import {
  destroyOnboardingTour,
  isOnboardingTourRunning,
  startOnboardingTour,
} from "./driverHost";

function step(stepId: StepId, element?: string): DriveStep {
  return {
    element,
    popover: { title: stepId, description: stepId },
    data: { stepId },
  };
}

function createCallbacks() {
  return {
    onStepViewed: vi.fn(),
    onStepCompleted: vi.fn(),
    onPaused: vi.fn(),
    onContinueToForm: vi.fn(),
    onBackToHome: vi.fn(),
  };
}

function latestConfig(): DriverConfig {
  const calls = driverMock.mock.calls;
  const config = calls[calls.length - 1]?.[0] as DriverConfig | undefined;
  if (!config) {
    throw new Error("driver() was not called");
  }
  return config;
}

function latestDriver(): MockDriver {
  const results = driverMock.mock.results;
  const instance = results[results.length - 1]?.value as MockDriver | undefined;
  if (!instance) {
    throw new Error("driver() did not return an instance");
  }
  return instance;
}

beforeEach(() => {
  destroyOnboardingTour();
  driverMock.mockReset();
  loggerWarn.mockReset();
  notifyUploadNext.mockReset();
  notifyMappingNext.mockReset();
  notifyWizardScreen.mockReset();
  registerTourRefresh.mockReset();
  subscribeImportReached.mockReset();
  setImportReachedHandler(null);

  driverMock.mockImplementation((config: DriverConfig) => {
    const instance: MockDriver = {
      isActive: vi.fn(() => true),
      destroy: vi.fn(),
      drive: vi.fn(),
      moveNext: vi.fn(),
      movePrevious: vi.fn(),
      moveTo: vi.fn(),
      refresh: vi.fn(),
      getActiveStep: vi.fn(() => config.steps[0]),
    };
    return instance;
  });
});

afterEach(() => {
  destroyOnboardingTour();
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("driverHost lifecycle", () => {
  it("reports that no tour is running before start", () => {
    expect(isOnboardingTourRunning()).toBe(false);
  });

  it("warns and skips starting when steps are empty", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    expect(loggerWarn).toHaveBeenCalledWith("[onboarding] Tour has no steps");
    expect(driverMock).not.toHaveBeenCalled();
    expect(isOnboardingTourRunning()).toBe(false);
  });

  it("starts a tour, registers refresh, and marks the tour active", () => {
    const callbacks = createCallbacks();
    const steps = [step("home-intro"), step("tithe-balance")];

    startOnboardingTour({
      steps,
      dir: "rtl",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    expect(driverMock).toHaveBeenCalledTimes(1);
    expect(latestDriver().drive).toHaveBeenCalledWith(0);
    expect(isOnboardingTourRunning()).toBe(true);
    expect(registerTourRefresh).toHaveBeenCalledWith(expect.any(Function));
    expect(subscribeImportReached).toHaveBeenCalledTimes(1);
  });

  it("honors startIndex when driving", () => {
    const callbacks = createCallbacks();
    const steps = [step("home-intro"), step("tithe-balance"), step("date-range")];

    startOnboardingTour({
      steps,
      startIndex: 2,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    expect(latestDriver().drive).toHaveBeenCalledWith(2);
  });

  it("destroys the active tour and clears refresh registration", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [step("home-intro")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();

    destroyOnboardingTour();

    expect(instance.destroy).toHaveBeenCalledTimes(1);
    expect(registerTourRefresh).toHaveBeenLastCalledWith(null);
    expect(isOnboardingTourRunning()).toBe(false);
  });

  it("replaces a running tour when starting another", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [step("home-intro")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const first = latestDriver();

    startOnboardingTour({
      steps: [step("transaction-form")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    expect(first.destroy).toHaveBeenCalledTimes(1);
    expect(driverMock).toHaveBeenCalledTimes(2);
    expect(isOnboardingTourRunning()).toBe(true);
  });
});

describe("driverHost callbacks", () => {
  it("sets popover direction on render", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [step("home-intro")],
      dir: "rtl",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    const wrapper = document.createElement("div");
    latestConfig().onPopoverRender?.({ wrapper });
    expect(wrapper.getAttribute("dir")).toBe("rtl");
  });

  it("records viewed and completed steps while highlighting", () => {
    const callbacks = createCallbacks();
    const steps = [step("home-intro"), step("tithe-balance")];
    startOnboardingTour({
      steps,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    const config = latestConfig();
    config.onHighlightStarted?.(undefined, steps[0], { index: 0 });
    config.onHighlightStarted?.(undefined, steps[1], { index: 1 });

    expect(callbacks.onStepViewed).toHaveBeenNthCalledWith(1, "home-intro");
    expect(callbacks.onStepViewed).toHaveBeenNthCalledWith(2, "tithe-balance");
    expect(callbacks.onStepCompleted).toHaveBeenCalledWith("home-intro");
  });

  it("warns when a highlighted target element is missing", () => {
    const callbacks = createCallbacks();
    const missing = step("home-intro", "#missing-target");
    startOnboardingTour({
      steps: [missing],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    latestConfig().onHighlightStarted?.(undefined, missing, { index: 0 });

    expect(loggerWarn).toHaveBeenCalledWith(
      "[onboarding] Target missing for step",
      "home-intro",
    );
  });

  it("pauses and destroys on close", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [step("home-intro")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();

    latestConfig().onCloseClick?.();

    expect(callbacks.onPaused).toHaveBeenCalledTimes(1);
    expect(instance.destroy).toHaveBeenCalledTimes(1);
    expect(isOnboardingTourRunning()).toBe(false);
  });

  it("continues to the form from the continue-to-form next click", () => {
    const callbacks = createCallbacks();
    const continueStep = step("continue-to-form");
    startOnboardingTour({
      steps: [continueStep],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    latestDriver().getActiveStep.mockReturnValue(continueStep);

    latestConfig().onNextClick?.();

    expect(callbacks.onStepCompleted).toHaveBeenCalledWith("continue-to-form");
    expect(callbacks.onContinueToForm).toHaveBeenCalledTimes(1);
  });

  it("notifies import upload next and advances", () => {
    const callbacks = createCallbacks();
    const uploadStep = step("import-upload");
    startOnboardingTour({
      steps: [uploadStep, step("import-mapping")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();
    instance.getActiveStep.mockReturnValue(uploadStep);

    latestConfig().onNextClick?.();

    expect(notifyUploadNext).toHaveBeenCalledTimes(1);
    expect(instance.moveNext).toHaveBeenCalledTimes(1);
  });

  it("notifies import mapping next and advances", () => {
    const callbacks = createCallbacks();
    const mappingStep = step("import-mapping");
    startOnboardingTour({
      steps: [mappingStep, step("import-review")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();
    instance.getActiveStep.mockReturnValue(mappingStep);

    latestConfig().onNextClick?.();

    expect(notifyMappingNext).toHaveBeenCalledTimes(1);
    expect(instance.moveNext).toHaveBeenCalledTimes(1);
  });

  it("goes back home from the transaction-form previous click", () => {
    const callbacks = createCallbacks();
    const formStep = step("transaction-form");
    startOnboardingTour({
      steps: [formStep],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    latestDriver().getActiveStep.mockReturnValue(formStep);

    latestConfig().onPrevClick?.();

    expect(callbacks.onBackToHome).toHaveBeenCalledTimes(1);
    expect(latestDriver().movePrevious).not.toHaveBeenCalled();
  });

  it("moves previous for a normal step", () => {
    const callbacks = createCallbacks();
    const steps = [step("home-intro"), step("tithe-balance")];
    startOnboardingTour({
      steps,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const config = latestConfig();
    const instance = latestDriver();
    config.onHighlightStarted?.(undefined, steps[1], { index: 1 });
    instance.getActiveStep.mockReturnValue(steps[1]);

    config.onPrevClick?.();

    expect(instance.movePrevious).toHaveBeenCalledTimes(1);
  });

  it("pauses on done for a normal last step", () => {
    const callbacks = createCallbacks();
    const last = step("transaction-import");
    startOnboardingTour({
      steps: [last],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();
    instance.getActiveStep.mockReturnValue(last);

    latestConfig().onDoneClick?.();

    expect(callbacks.onStepCompleted).toHaveBeenCalledWith("transaction-import");
    expect(callbacks.onPaused).toHaveBeenCalledTimes(1);
    expect(instance.destroy).toHaveBeenCalledTimes(1);
  });

  it("continues to form on done for continue-to-form", () => {
    const callbacks = createCallbacks();
    const continueStep = step("continue-to-form");
    startOnboardingTour({
      steps: [continueStep],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    latestDriver().getActiveStep.mockReturnValue(continueStep);

    latestConfig().onDoneClick?.();

    expect(callbacks.onContinueToForm).toHaveBeenCalledTimes(1);
    expect(callbacks.onPaused).not.toHaveBeenCalled();
  });

  it("advances on done for unfinished import screens", () => {
    const callbacks = createCallbacks();
    const uploadStep = step("import-upload");
    startOnboardingTour({
      steps: [uploadStep, step("import-mapping")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();
    instance.getActiveStep.mockReturnValue(uploadStep);

    latestConfig().onDoneClick?.();

    expect(notifyUploadNext).toHaveBeenCalledTimes(1);
    expect(instance.moveNext).toHaveBeenCalledTimes(1);
    expect(callbacks.onPaused).not.toHaveBeenCalled();
  });
});

describe("driverHost destroy and import reach wiring", () => {
  it("continues to form when destroy starts on continue-to-form", () => {
    const callbacks = createCallbacks();
    const continueStep = step("continue-to-form");
    startOnboardingTour({
      steps: [continueStep],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    latestDriver().getActiveStep.mockReturnValue(continueStep);

    latestConfig().onDestroyStarted?.();

    expect(callbacks.onContinueToForm).toHaveBeenCalledTimes(1);
    expect(callbacks.onPaused).not.toHaveBeenCalled();
  });

  it("ignores destroy-started while on unfinished import steps", () => {
    const callbacks = createCallbacks();
    const mappingStep = step("import-mapping");
    startOnboardingTour({
      steps: [mappingStep],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    latestDriver().getActiveStep.mockReturnValue(mappingStep);

    latestConfig().onDestroyStarted?.();

    expect(callbacks.onPaused).not.toHaveBeenCalled();
    expect(callbacks.onContinueToForm).not.toHaveBeenCalled();
  });

  it("pauses when destroy starts on a normal step", () => {
    const callbacks = createCallbacks();
    const home = step("home-intro");
    startOnboardingTour({
      steps: [home],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });
    const instance = latestDriver();
    instance.getActiveStep.mockReturnValue(home);

    latestConfig().onDestroyStarted?.();

    expect(callbacks.onPaused).toHaveBeenCalledTimes(1);
    expect(instance.destroy).toHaveBeenCalledTimes(1);
  });

  it("moves to the import-mapping step when mapping is reached", () => {
    const callbacks = createCallbacks();
    const steps = [
      step("import-upload"),
      step("import-mapping"),
      step("import-review"),
    ];
    startOnboardingTour({
      steps,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    const handler = getImportReachedHandler();
    expect(handler).toBeTypeOf("function");
    handler?.("mapping");

    expect(latestDriver().moveTo).toHaveBeenCalledWith(1);
  });

  it("moves to the import-review step when review is reached", () => {
    const callbacks = createCallbacks();
    const steps = [
      step("import-upload"),
      step("import-mapping"),
      step("import-review"),
    ];
    startOnboardingTour({
      steps,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    getImportReachedHandler()?.("review");
    expect(latestDriver().moveTo).toHaveBeenCalledWith(2);
  });

  it("refreshes the active driver through the registered callback", () => {
    const callbacks = createCallbacks();
    startOnboardingTour({
      steps: [step("home-intro")],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    const refreshCalls = registerTourRefresh.mock.calls;
    const refresh = refreshCalls[refreshCalls.length - 1]?.[0] as
      | (() => void)
      | null;
    expect(refresh).toBeTypeOf("function");
    refresh?.();
    expect(latestDriver().refresh).toHaveBeenCalledTimes(1);
  });

  it("syncs import wizard screens for import steps on start and highlight", () => {
    const callbacks = createCallbacks();
    const steps = [step("import-upload"), step("import-mapping")];
    startOnboardingTour({
      steps,
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    expect(notifyWizardScreen).toHaveBeenCalledWith("upload");

    latestConfig().onHighlightStarted?.(undefined, steps[1], { index: 1 });
    expect(notifyWizardScreen).toHaveBeenCalledWith("mapping");
  });
});

describe("driverHost extra quick-add stages", () => {
  it("adds stage frames for card-quick-add targets and clears them on destroy", () => {
    const callbacks = createCallbacks();
    const quickAdd = step("card-quick-add");
    const primary = document.createElement("button");
    primary.setAttribute("data-onboarding", "card-quick-add");
    const secondary = document.createElement("button");
    secondary.setAttribute("data-onboarding", "card-quick-add");
    document.body.append(primary, secondary);

    const overlay = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    overlay.classList.add("driver-overlay");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M0,0 h10 v10 h-10 z M20,20 h5 v5 h-5 z");
    overlay.appendChild(path);
    document.body.appendChild(overlay);

    startOnboardingTour({
      steps: [quickAdd],
      dir: "ltr",
      nextBtnText: "Next",
      prevBtnText: "Back",
      doneBtnText: "Done",
      progressText: "{{current}}/{{total}}",
      callbacks,
    });

    latestConfig().onHighlightStarted?.(primary, quickAdd, { index: 0 });
    latestConfig().onHighlighted?.(primary, quickAdd);

    expect(
      document.querySelectorAll("[data-ten10-stage-frame]").length,
    ).toBeGreaterThan(0);
    expect(secondary.getAttribute("data-ten10-extra-stage")).toBe("true");
    expect(secondary.classList.contains("driver-active-element")).toBe(true);

    destroyOnboardingTour();

    expect(document.querySelectorAll("[data-ten10-stage-frame]")).toHaveLength(
      0,
    );
    expect(secondary.hasAttribute("data-ten10-extra-stage")).toBe(false);
    expect(secondary.classList.contains("driver-active-element")).toBe(false);
  });
});
