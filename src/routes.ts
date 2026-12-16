import {
  createRouter,
  createRootRoute,
  createRoute,
  createHashHistory,
  createBrowserHistory,
  redirect,
  lazyRouteComponent,
} from "@tanstack/react-router";
import App from "./App";
import { getCachedSession } from "./lib/supabaseClient";
import { checkIsAdmin } from "./lib/data-layer/admin.service";
import { PUBLIC_ROUTES } from "./lib/constants";
import { SUPPORT_FAILED_PATH, SUPPORT_THANKS_PATH } from "./lib/support-payment";
import {
  validateGuideSearch,
  validateHalachaSearch,
} from "./lib/guides/search";

// Critical pages loaded synchronously (needed immediately)
import { HomePage } from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import { NotFoundPage } from "./pages/NotFoundPage";

// Lazy-loaded pages for code splitting
const LandingPage = lazyRouteComponent(
  () => import("./pages/LandingPage"),
  "default"
);
const AddTransactionPage = lazyRouteComponent(
  () => import("./pages/AddTransactionPage"),
  "AddTransactionPage"
);
const HalachaPage = lazyRouteComponent(
  () => import("./pages/HalachaPage"),
  "HalachaPage"
);
const SettingsPage = lazyRouteComponent(
  () => import("./pages/SettingsPage"),
  "SettingsPage"
);
const AboutPage = lazyRouteComponent(
  () => import("./pages/AboutPage"),
  "AboutPage"
);
const GuideArticlePage = lazyRouteComponent(
  () => import("./pages/GuideArticlePage"),
  "GuideArticlePage"
);
const GuidesHubPage = lazyRouteComponent(
  () => import("./pages/GuidesHubPage"),
  "GuidesHubPage"
);
const ProfilePage = lazyRouteComponent(
  () => import("./pages/ProfilePage"),
  "ProfilePage"
);
const AnalyticsPage = lazyRouteComponent(
  () => import("./pages/AnalyticsPage"),
  "AnalyticsPage"
);
const TransactionsTable = lazyRouteComponent(
  () => import("./pages/TransactionsTable"),
  "TransactionsTable"
);
const RecurringTransactionsTable = lazyRouteComponent(
  () => import("./pages/RecurringTransactionsTable"),
  "RecurringTransactionsTable"
);
const ForgotPasswordPage = lazyRouteComponent(
  () => import("./pages/ForgotPasswordPage"),
  "default" // default export
);
const ResetPasswordPage = lazyRouteComponent(
  () => import("./pages/ResetPasswordPage"),
  "default" // default export
);
const UnsubscribePage = lazyRouteComponent(
  () => import("./pages/UnsubscribePage"),
  "default" // default export
);
const PrivacyPage = lazyRouteComponent(
  () => import("./pages/PrivacyPage"),
  "PrivacyPage"
);
const TermsPage = lazyRouteComponent(
  () => import("./pages/TermsPage"),
  "TermsPage"
);
const BetaTermsPage = lazyRouteComponent(
  () => import("./pages/BetaTermsPage"),
  "BetaTermsPage"
);
const AccessibilityPage = lazyRouteComponent(
  () => import("./pages/AccessibilityPage"),
  "AccessibilityPage"
);
const AdminDashboardPage = lazyRouteComponent(
  () => import("./pages/AdminDashboardPage"),
  "AdminDashboardPage"
);
const TransactionImportPage = lazyRouteComponent(
  () => import("./pages/TransactionImportPage"),
  "TransactionImportPage"
);
const ChangelogPage = lazyRouteComponent(
  () => import("./pages/ChangelogPage"),
  "ChangelogPage"
);
const SupportThanksPage = lazyRouteComponent(
  () => import("./pages/SupportResultPage"),
  "SupportThanksPage"
);
const SupportFailedPage = lazyRouteComponent(
  () => import("./pages/SupportResultPage"),
  "SupportFailedPage"
);

const rootRoute = createRootRoute({
  component: App,
  notFoundComponent: NotFoundPage,
  beforeLoad: async ({ location }) => {
    if (import.meta.env.DEV && location.pathname.startsWith("/dev/")) return;
    // --- Platform Check ---
    // A simple, synchronous check for the Tauri-injected global.
    // This runs before React components, so we can't use the context/manager here.
    // @ts-expect-error -- this is a Tauri-specific global
    const isDesktop = !!window.__TAURI_INTERNALS__;

    if (isDesktop) {
      return; // Allow access on desktop regardless of auth state
    }

    // --- Web Platform Auth Check ---
    // For public routes, skip the session check entirely to improve load time
    if (PUBLIC_ROUTES.includes(location.pathname)) {
      return; // Skip session check for public routes
    }

    // Use cached session to avoid duplicate network requests (only for protected routes)
    const {
      data: { session },
    } = await getCachedSession();

    // Check if the user is trying to access a protected route on the web without a session
    if (!session) {
      // Redirect to the login page
      throw redirect({
        to: "/login", // Target route
        // search: { redirect: location.href }, // Optional: pass original location to redirect back after login
        replace: true, // Replace history entry to avoid back button issues
      });
    }

    // Optional: Redirect logged-in web users away from login/signup pages
    // if (session && PUBLIC_ROUTES.includes(location.pathname)) {
    //   throw redirect({
    //     to: '/',
    //     replace: true,
    //   });
    // }

    // Allow access if user has session OR is accessing a public route on the web
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: HomePage,
});

const addTransactionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/add-transaction",
  component: AddTransactionPage,
});

const halachaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/halacha",
  component: HalachaPage,
  validateSearch: validateHalachaSearch,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about",
  component: AboutPage,
});

const guidesHubRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about/guides",
  component: GuidesHubPage,
});

// Deep links use ?s=<section>, never #: desktop runs on hash history.
const guideArticleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/about/guides/$slug",
  component: GuideArticlePage,
  validateSearch: validateGuideSearch,
});

const changelogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/changelog",
  component: ChangelogPage,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/profile",
  component: ProfilePage,
});

const analyticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/analytics",
  component: AnalyticsPage,
});

const transactionsTableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/transactions-table",
  // By omitting the component, this route becomes a "layout-less" or "grouping" route
});

const transactionsTableIndexRoute = createRoute({
  getParentRoute: () => transactionsTableRoute,
  path: "/",
  component: TransactionsTable,
});

const recurringTransactionsRoute = createRoute({
  getParentRoute: () => transactionsTableRoute,
  path: "/recurring-transactions",
  component: RecurringTransactionsTable,
});

const transactionImportRoute = createRoute({
  getParentRoute: () => transactionsTableRoute,
  path: "/import",
  component: TransactionImportPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  component: SignupPage,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: ResetPasswordPage,
});

const unsubscribeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/unsubscribe",
  component: UnsubscribePage,
});

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/landing",
  component: LandingPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/terms",
  component: TermsPage,
});

const betaTermsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/beta-terms",
  component: BetaTermsPage,
});

const accessibilityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/accessibility",
  component: AccessibilityPage,
});

const supportThanksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SUPPORT_THANKS_PATH,
  component: SupportThanksPage,
});

const supportFailedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: SUPPORT_FAILED_PATH,
  component: SupportFailedPage,
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin",
  component: AdminDashboardPage,
  beforeLoad: async () => {
    // Check if on desktop - admin panel is web-only
    // @ts-expect-error -- this is a Tauri-specific global
    const isDesktop = !!window.__TAURI_INTERNALS__;

    if (isDesktop) {
      throw redirect({
        to: "/",
        replace: true,
      });
    }

    // Light admin gate — is_admin_user(), not the fat dashboard stats RPC
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) {
      throw redirect({
        to: "/",
        replace: true,
      });
    }
  },
});

const assistantGalleryRoute = import.meta.env.DEV
  ? createRoute({
      getParentRoute: () => rootRoute,
      path: "/dev/assistant",
      component: lazyRouteComponent(
        () => import("./pages/dev/AssistantGalleryPage"),
        "AssistantGalleryPage",
      ),
    })
  : null;

const routeTree = rootRoute.addChildren([
  indexRoute,
  addTransactionRoute,
  halachaRoute,
  settingsRoute,
  aboutRoute,
  guidesHubRoute,
  guideArticleRoute,
  changelogRoute,
  profileRoute,
  analyticsRoute,
  loginRoute,
  signupRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  unsubscribeRoute,
  landingRoute,
  privacyRoute,
  termsRoute,
  betaTermsRoute,
  accessibilityRoute,
  supportThanksRoute,
  supportFailedRoute,
  adminRoute,
  transactionsTableRoute.addChildren([
    transactionsTableIndexRoute,
    recurringTransactionsRoute,
    transactionImportRoute,
  ]),
  ...(assistantGalleryRoute ? [assistantGalleryRoute] : []),
]);

// Use hash history on Tauri desktop so that refreshing on a nested route
// (e.g. /transactions-table/import) always loads from tauri://localhost/
// instead of triggering the MIME-type error caused by relative asset paths.
// On web, browser history is used unchanged.
const isTauri =
  typeof window !== "undefined" &&
  !!(window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;

const history = isTauri ? createHashHistory() : createBrowserHistory();

export const router = createRouter({ routeTree, history });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
