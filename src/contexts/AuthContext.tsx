import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { Session, User as SupabaseUser } from "@supabase/supabase-js";
import { supabase, getCachedSession, invalidateSessionCache } from "@/lib/supabaseClient";
import { toast } from "sonner";
import { useDonationStore } from "@/lib/store";
import i18n from "@/lib/i18n";
import { logger } from "@/lib/logger";
import { usePlatform } from "./PlatformContext";
import { CurrencySyncService } from "@/lib/services/currency-sync.service";
import { PreferencesSyncService } from "@/lib/services/preferences-sync.service";
import { resetPostHogUser } from "@/lib/analytics/posthogClient";
import { syncPostHogUserIdentity } from "@/lib/analytics/posthogIdentity.service";
import { trackProductEvent } from "@/lib/analytics/productAnalytics";
import {
  clearSignupTracking,
  trackOAuthSignupIfNew,
} from "@/lib/analytics/signupTracking";
import { clearAiAccessCache } from "@/lib/ai/ai-access-cache";
import { clearSharedIntake } from "@/lib/ai/share-target";
import { useCalendarPreview } from "@/lib/calendar/calendar-preview";

export type { SupabaseUser as User };

interface AuthContextType {
  session: Session | null;
  user: SupabaseUser | null;
  loading: boolean;
  signOut: () => Promise<void>;
}


/** Analytics must never break sign-in or sign-out. */
function runAuthAnalytics(action: () => void): void {
  try {
    action();
  } catch {
    // Swallow: a PostHog failure must not skip session bookkeeping.
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialSetupDone, setInitialSetupDone] = useState(false);
  const { platform } = usePlatform();
  const hasHydrated = useDonationStore((state) => state._hasHydrated);
  /** Last user id we already treated as signed-in (avoids refresh/focus noise). */
  const lastAuthedUserIdRef = useRef<string | null>(null);
  /** True after the first getCachedSession() settles — gates login analytics. */
  const initialSessionResolvedRef = useRef(false);

  useEffect(() => {
    logger.log("AuthContext: Initializing auth state listener.");
    setLoading(true);

    getCachedSession()
      .then(({ data: { session: initialSession } }) => {
        logger.log(
          "AuthContext: Initial session resolved.",
          initialSession ? "Session found." : "No session."
        );
        setSession(initialSession);
        const initialUser = initialSession?.user ?? null;
        setUser(initialUser);
        lastAuthedUserIdRef.current = initialUser?.id ?? null;
        initialSessionResolvedRef.current = true;
        if (initialUser) {
          // An OAuth return lands here already signed in (the session is read
          // from the callback URL during init), so a new Google user is
          // recognised here as well as on the SIGNED_IN event below.
          runAuthAnalytics(() => {
            trackOAuthSignupIfNew(initialUser);
          });
          void syncPostHogUserIdentity(initialUser, i18n.language);
        }
        setLoading(false);
      })
      .catch((error) => {
        logger.error("Error getting initial session:", error);
        initialSessionResolvedRef.current = true;
        setLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, newAuthStateSession) => {
        logger.log(`AuthContext: Auth state changed. Event: ${event}`);

        invalidateSessionCache();

        setSession(newAuthStateSession);
        const newCurrentUser = newAuthStateSession?.user ?? null;
        setUser(newCurrentUser);

        if (event === "SIGNED_OUT") {
          // A pending share belongs to whoever was signed in; the next account must not receive it.
          void clearSharedIntake().catch(() => undefined);
          clearAiAccessCache();
          if (lastAuthedUserIdRef.current != null) {
            runAuthAnalytics(() => {
              trackProductEvent("logout_completed");
              resetPostHogUser();
            });
          }
          clearSignupTracking();
          lastAuthedUserIdRef.current = null;
        } else if (
          newCurrentUser &&
          (event === "SIGNED_IN" || event === "INITIAL_SESSION")
        ) {
          // Supabase may re-emit SIGNED_IN on tab focus / session restore.
          // Count login only on a real transition into a (new) authenticated user.
          const isFreshLogin =
            event === "SIGNED_IN" &&
            initialSessionResolvedRef.current &&
            lastAuthedUserIdRef.current !== newCurrentUser.id;

          if (isFreshLogin) {
            const provider =
              newAuthStateSession?.user?.app_metadata?.provider ?? "email";
            runAuthAnalytics(() => {
              trackProductEvent("login_completed", { method: String(provider) });
            });
          }

          runAuthAnalytics(() => {
            trackOAuthSignupIfNew(newCurrentUser);
          });

          if (lastAuthedUserIdRef.current !== newCurrentUser.id) {
            void syncPostHogUserIdentity(newCurrentUser, i18n.language);
          }
          // Another account took over this tab without a sign-out: drop the previous account's pending share.
          if (lastAuthedUserIdRef.current !== null && lastAuthedUserIdRef.current !== newCurrentUser.id) {
            void clearSharedIntake().catch(() => undefined);
            clearAiAccessCache();
          }
          lastAuthedUserIdRef.current = newCurrentUser.id;
        }

        setLoading(false);
      }
    );

    return () => {
      logger.log("AuthContext: Unsubscribing auth listener.");
      authListener?.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (platform === "loading") return;

    if (!user) {
      setInitialSetupDone(false);
      return;
    }

    if (!hasHydrated || initialSetupDone) return;

    useDonationStore.setState({ lastDbFetchTimestamp: Date.now() });

    if (platform === "web") {
      CurrencySyncService.syncDefaultCurrency(user.id);
      PreferencesSyncService.syncPreferences(user.id);
    }

    setInitialSetupDone(true);
  }, [user, platform, hasHydrated, initialSetupDone]);

  const signOut = async () => {
    setLoading(true);

    const { error } = await supabase.auth.signOut();
    if (error) {
      logger.error("Error signing out:", error);
      toast.error(
        i18n.t("auth.signOut.error", "Sign out failed: ") + error.message
      );
      setLoading(false);
    } else {
      invalidateSessionCache();
      useCalendarPreview.getState().clearPreview();
    }
  };

  const value = {
    session,
    user,
    loading,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
