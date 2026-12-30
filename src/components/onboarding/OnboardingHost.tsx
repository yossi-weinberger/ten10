import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { usePlatform } from "@/contexts/PlatformContext";
import { PUBLIC_ROUTES } from "@/lib/constants";
import { getTransactionsCountStrict } from "@/lib/data-layer/transactions.service";
import { supabase } from "@/lib/supabaseClient";
import { useDonationStore } from "@/lib/store";
import {
  CURRENT_ONBOARDING_VERSION,
  IMPORT_TOUR_ID,
} from "@/lib/onboarding/constants";
import {
  isOnboardingEligible,
  resolveTransactionOnboardingOutcome,
} from "@/lib/onboarding/eligibility";
import { isNewUserOnboardingEnabled } from "@/lib/onboarding/flags";
import {
  completeOnboarding,
  getOnboardingState,
  isOnboardingTourActive,
  setOnboardingTourActive,
  skipOnboarding,
  startOnboarding,
  updateOnboardingChecklist,
} from "@/lib/onboarding/persistence";
import {
  trackOnboardingCompleted,
  trackOnboardingOffered,
  trackOnboardingRestarted,
  trackOnboardingSkipped,
  trackOnboardingStarted,
  trackOnboardingStepCompleted,
  trackOnboardingStepViewed,
} from "@/lib/onboarding/analytics";
import { subscribeOnboardingTransactionCreated } from "@/lib/onboarding/transactionBridge";
import { subscribeOnboardingBlockingModal } from "@/lib/onboarding/modalBridge";
import { markCurrentWhatsNewSeen } from "@/lib/onboarding/whatsNew";
import type { PageTourId, StepId } from "@/lib/onboarding/types";
import {
  destroyOnboardingTour,
  startOnboardingTour,
} from "@/lib/onboarding/driverHost";
import {
  buildFirstRunSteps,
  firstRunCopyFromTranslator,
  firstRunStartIndex,
  shouldDriveFirstRunTour,
  shouldDriveImportTour,
} from "@/lib/onboarding/tours/firstRun";
import { buildImportTourSteps } from "@/lib/onboarding/tours/importTour";
import { logger } from "@/lib/logger";
import { WelcomeDialog } from "./WelcomeDialog";
import { OnboardingSuccessDialog } from "./OnboardingSuccessDialog";
import {
  OnboardingUiContext,
  type OnboardingUiValue,
} from "./OnboardingContext";

const CURRENT_TERMS_VERSION = "v1.0";
const TRANSACTION_PROBE_RETRY_DELAY_MS = 300;

async function hasAcceptedCurrentTerms(
  platform: "web" | "desktop",
  userId: string | undefined,
  storeVersion: string | null | undefined,
): Promise<boolean> {
  if (platform === "desktop") {
    return storeVersion === CURRENT_TERMS_VERSION;
  }
  if (!userId) return false;

  const { data, error } = await supabase
    .from("profiles")
    .select("terms_accepted_at, terms_version")
    .eq("id", userId)
    .single();

  if (error || !data) return false;
  return Boolean(data.terms_accepted_at) && data.terms_version === CURRENT_TERMS_VERSION;
}

export function OnboardingHost({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { platform } = usePlatform();
  const { t, i18n, ready } = useTranslation("onboarding");
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hasHydrated = useDonationStore((state) => state._hasHydrated);
  const onboarding = useDonationStore((state) => state.settings.onboarding);
  const termsAcceptedVersion = useDonationStore(
    (state) => state.settings.termsAcceptedVersion,
  );

  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [transactionProbe, setTransactionProbe] = useState<
    "pending" | "empty" | "has"
  >("pending");
  const [tourTick, setTourTick] = useState(0);
  const [helpTour, setHelpTour] = useState<PageTourId | null>(null);
  const offeredRef = useRef(false);
  const previewWelcomeRef = useRef(false);
  const resumeStepRef = useRef<StepId | null>(null);
  const pathnameRef = useRef(pathname);
  const helpTourRef = useRef(helpTour);
  pathnameRef.current = pathname;
  helpTourRef.current = helpTour;

  const isPublicPath = PUBLIC_ROUTES.includes(pathname);
  const tourActive = isOnboardingTourActive();
  const status = onboarding?.status ?? "idle";

  const refreshTourTick = useCallback(() => {
    setTourTick((value) => value + 1);
  }, []);

  const pauseTour = useCallback(() => {
    setOnboardingTourActive(false);
    destroyOnboardingTour();
    refreshTourTick();
  }, [refreshTourTick]);

  const continueToForm = useCallback(() => {
    void navigate({ to: "/add-transaction" });
  }, [navigate]);

  const continueToFormFromHelp = useCallback(() => {
    resumeStepRef.current = null;
    setHelpTour("form");
    void navigate({ to: "/add-transaction" });
  }, [navigate]);

  const backToHome = useCallback(() => {
    resumeStepRef.current = "continue-to-form";
    void navigate({ to: "/" });
  }, [navigate]);

  const backToHomeFromHelp = useCallback(() => {
    resumeStepRef.current = "continue-to-form";
    setHelpTour("home");
    void navigate({ to: "/" });
  }, [navigate]);

  const startPageTour = useCallback(
    (tour: PageTourId) => {
      if (isOnboardingTourActive() || welcomeOpen) return;
      setHelpTour(tour);
      refreshTourTick();
    },
    [refreshTourTick, welcomeOpen],
  );

  const stopHelpTour = useCallback(() => {
    setHelpTour(null);
    destroyOnboardingTour();
    refreshTourTick();
  }, [refreshTourTick]);

  useEffect(() => {
    if (!hasHydrated || platform === "loading" || isPublicPath) return;

    let cancelled = false;
    let probeResolved = false;
    let probeInFlight = false;
    let onlineReprobeUsed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const applyCount = (count: number) => {
      if (cancelled) return;
      probeResolved = true;
      setTransactionProbe(count > 0 ? "has" : "empty");
    };

    const waitForRetryBackoff = () =>
      new Promise<void>((resolve) => {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          resolve();
        }, TRANSACTION_PROBE_RETRY_DELAY_MS);
      });

    const probeTransactions = async () => {
      if (cancelled || probeResolved || probeInFlight) return;
      probeInFlight = true;

      try {
        try {
          applyCount(await getTransactionsCountStrict());
          return;
        } catch (firstError) {
          logger.error("[onboarding] Failed to count transactions:", firstError);
        }

        if (cancelled) return;

        await waitForRetryBackoff();
        if (cancelled) return;

        try {
          applyCount(await getTransactionsCountStrict());
        } catch (error) {
          logger.error("[onboarding] Failed to count transactions:", error);
        }
      } finally {
        probeInFlight = false;
      }
    };

    const handleOnline = () => {
      if (cancelled || probeResolved || probeInFlight || onlineReprobeUsed) {
        return;
      }
      onlineReprobeUsed = true;
      void probeTransactions();
    };

    void probeTransactions();
    window.addEventListener("online", handleOnline);

    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      window.removeEventListener("online", handleOnline);
    };
  }, [hasHydrated, platform, isPublicPath, status]);

  useEffect(() => {
    if (pathname !== "/analytics") return;
    if (getOnboardingState().analyticsOpened) return;
    updateOnboardingChecklist({ analyticsOpened: true });
  }, [pathname]);

  useEffect(() => {
    if (
      !ready ||
      !hasHydrated ||
      platform === "loading" ||
      isPublicPath ||
      transactionProbe === "pending" ||
      offeredRef.current
    ) {
      return;
    }

    let cancelled = false;

    const evaluateOffer = async () => {
      if (platform === "web" && !user) return;

      const previewFirstRun =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("onboarding") ===
          "first-run";
      if (previewFirstRun) {
        offeredRef.current = true;
        previewWelcomeRef.current = true;
        if (pathname !== "/") {
          void navigate({ to: "/" });
        }
        setWelcomeOpen(true);
        return;
      }

      const termsAccepted = await hasAcceptedCurrentTerms(
        platform === "desktop" ? "desktop" : "web",
        user?.id,
        termsAcceptedVersion,
      );
      if (cancelled) return;

      const eligible = isOnboardingEligible({
        platform: platform === "desktop" ? "desktop" : "web",
        userCreatedAt: user?.created_at ?? null,
        termsAccepted,
        transactionCount: transactionProbe === "has" ? 1 : 0,
        flagEnabled: isNewUserOnboardingEnabled(),
        onboarding: getOnboardingState(),
        currentVersion: CURRENT_ONBOARDING_VERSION,
      });

      if (!eligible) return;

      offeredRef.current = true;
      await markCurrentWhatsNewSeen({
        platform: platform === "desktop" ? "desktop" : "web",
        userId: user?.id ?? null,
      });
      if (cancelled) return;
      trackOnboardingOffered();
      setWelcomeOpen(true);
    };

    void evaluateOffer();
    return () => {
      cancelled = true;
    };
  }, [
    ready,
    hasHydrated,
    platform,
    isPublicPath,
    user,
    termsAcceptedVersion,
    transactionProbe,
    pathname,
    navigate,
  ]);

  useEffect(() => {
    return subscribeOnboardingBlockingModal((isOpen) => {
      if (isOpen) {
        destroyOnboardingTour();
        return;
      }
      if (isOnboardingTourActive()) {
        resumeStepRef.current =
          pathnameRef.current === "/" ? "card-quick-add" : null;
        refreshTourTick();
        return;
      }
      if (helpTourRef.current === "home" && pathnameRef.current === "/") {
        resumeStepRef.current = "card-quick-add";
        refreshTourTick();
      }
    });
  }, [refreshTourTick]);

  useEffect(() => {
    return subscribeOnboardingTransactionCreated(() => {
      const outcome = resolveTransactionOnboardingOutcome({
        status: getOnboardingState().status,
        tourActive: isOnboardingTourActive(),
      });

      if (outcome === "ignore") return;

      completeOnboarding();
      setTransactionProbe("has");
      destroyOnboardingTour();
      refreshTourTick();
      trackOnboardingCompleted();

      if (outcome === "success_dialog") {
        setSuccessOpen(true);
      }
    });
  }, [refreshTourTick]);

  useEffect(() => {
    if (!ready || isPublicPath || welcomeOpen) {
      destroyOnboardingTour();
      return;
    }

    const dir = i18n.dir() === "rtl" ? "rtl" : "ltr";

    if (helpTour === "import" && shouldDriveImportTour(pathname)) {
      startOnboardingTour({
        steps: buildImportTourSteps({
          next: t("tour.next"),
          prev: t("tour.prev"),
          done: t("tour.done"),
          introTitle: t("importTour.introTitle"),
          introDescription: t("importTour.introDescription"),
          uploadTitle: t("importTour.uploadTitle"),
          uploadDescription: t("importTour.uploadDescription"),
          mappingTitle: t("importTour.mappingTitle"),
          mappingDescription: t("importTour.mappingDescription"),
          reviewTitle: t("importTour.reviewTitle"),
          reviewDescription: t("importTour.reviewDescription"),
          approveTitle: t("importTour.approveTitle"),
          approveDescription: t("importTour.approveDescription"),
          stepsTitle: t("importTour.stepsTitle"),
          stepsDescription: t("importTour.stepsDescription"),
        }),
        dir,
        nextBtnText: t("tour.next"),
        prevBtnText: t("tour.prev"),
        doneBtnText: t("tour.done"),
        progressText: t("tour.progress"),
        callbacks: {
          onStepViewed: (stepId) =>
            trackOnboardingStepViewed(stepId, IMPORT_TOUR_ID),
          onStepCompleted: (stepId) =>
            trackOnboardingStepCompleted(stepId, IMPORT_TOUR_ID),
          onPaused: stopHelpTour,
        },
      });

      return () => {
        destroyOnboardingTour();
      };
    }

    const helpOnHome = helpTour === "home" && pathname === "/";
    const helpOnForm =
      helpTour === "form" && pathname.startsWith("/add-transaction");

    if (helpOnHome || helpOnForm) {
      const resumeStepId = resumeStepRef.current;
      resumeStepRef.current = null;
      startOnboardingTour({
        steps: buildFirstRunSteps(
          firstRunCopyFromTranslator(t),
          dir,
          pathname,
          { help: true },
        ),
        startIndex: firstRunStartIndex(pathname, resumeStepId),
        dir,
        nextBtnText: t("tour.next"),
        prevBtnText: t("tour.prev"),
        doneBtnText: t("tour.done"),
        progressText: t("tour.progress"),
        callbacks: {
          onStepViewed: trackOnboardingStepViewed,
          onStepCompleted: trackOnboardingStepCompleted,
          onPaused: stopHelpTour,
          onContinueToForm: helpOnHome ? continueToFormFromHelp : undefined,
          onBackToHome: helpOnForm ? backToHomeFromHelp : undefined,
        },
      });

      return () => {
        destroyOnboardingTour();
      };
    }

    if (helpTour) {
      return;
    }

    if (!tourActive || !shouldDriveFirstRunTour(pathname)) {
      destroyOnboardingTour();
      return;
    }

    const resumeStepId = resumeStepRef.current;
    resumeStepRef.current = null;
    startOnboardingTour({
      steps: buildFirstRunSteps(
        firstRunCopyFromTranslator(t),
        dir,
        pathname,
      ),
      startIndex: firstRunStartIndex(pathname, resumeStepId),
      dir,
      nextBtnText: t("tour.next"),
      prevBtnText: t("tour.prev"),
      doneBtnText: t("tour.done"),
      progressText: t("tour.progress"),
      callbacks: {
        onStepViewed: trackOnboardingStepViewed,
        onStepCompleted: trackOnboardingStepCompleted,
        onPaused: pauseTour,
        onContinueToForm: continueToForm,
        onBackToHome: backToHome,
      },
    });

    return () => {
      destroyOnboardingTour();
    };
  }, [
    ready,
    tourActive,
    helpTour,
    pathname,
    welcomeOpen,
    isPublicPath,
    i18n,
    t,
    pauseTour,
    continueToForm,
    continueToFormFromHelp,
    backToHome,
    backToHomeFromHelp,
    stopHelpTour,
    tourTick,
  ]);

  const handleStart = () => {
    previewWelcomeRef.current = false;
    startOnboarding();
    setOnboardingTourActive(true);
    setWelcomeOpen(false);
    refreshTourTick();
    trackOnboardingStarted();
  };

  const handleSkip = () => {
    const previewOnly = previewWelcomeRef.current;
    previewWelcomeRef.current = false;
    if (!previewOnly) {
      skipOnboarding();
      trackOnboardingSkipped();
    }
    setWelcomeOpen(false);
    refreshTourTick();
  };

  const restartTour = useCallback(() => {
    setHelpTour(null);
    destroyOnboardingTour();
    setOnboardingTourActive(false);
    offeredRef.current = true;
    previewWelcomeRef.current = true;
    setWelcomeOpen(true);
    refreshTourTick();
    trackOnboardingRestarted();
  }, [refreshTourTick]);

  const dismissChecklist = useCallback(() => {
    updateOnboardingChecklist({ checklistDismissed: true });
  }, []);

  const showGettingStarted =
    !isPublicPath &&
    !onboarding?.checklistDismissed &&
    status !== "completed" &&
    (status === "started" || status === "skipped") &&
    !(transactionProbe === "has" && Boolean(onboarding?.analyticsOpened));

  const showHomeCta = showGettingStarted || tourActive || welcomeOpen;
  const isTourRunning = tourActive || welcomeOpen || helpTour !== null;

  const uiValue = useMemo<OnboardingUiValue>(
    () => ({
      showHomeCta,
      showGettingStarted,
      hasFirstTransaction: transactionProbe === "has",
      analyticsOpened: Boolean(onboarding?.analyticsOpened),
      isTourRunning,
      dismissChecklist,
      restartTour,
      startPageTour,
    }),
    [
      showHomeCta,
      showGettingStarted,
      transactionProbe,
      onboarding?.analyticsOpened,
      isTourRunning,
      dismissChecklist,
      restartTour,
      startPageTour,
    ],
  );

  return (
    <OnboardingUiContext.Provider value={uiValue}>
      {children}
      <WelcomeDialog
        open={welcomeOpen}
        pending={false}
        onStart={handleStart}
        onSkip={handleSkip}
      />
      <OnboardingSuccessDialog
        open={successOpen}
        onDismiss={() => setSuccessOpen(false)}
      />
    </OnboardingUiContext.Provider>
  );
}
