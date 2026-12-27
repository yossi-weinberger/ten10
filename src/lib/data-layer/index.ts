// The platform is no longer managed here. It is set once in App.tsx
// and retrieved via getPlatform() from the platformManager.

// --- All CRUD functions for Transactions (load, add, delete, update)
// --- and all calculation functions (fetch*) have been MOVED to their respective services.
// --- This file now contains higher-level logic and orchestrators.
// --- UPDATE: All orchestrator functions have been moved to their specific services.
// --- This file now acts solely as a facade to re-export functions from the data-layer.

// The handleTransactionSubmit function has been removed from this file.
// Its sole responsibility is now within transactionFormService.ts.

// Re-exporting functions from the new service files
// This allows other parts of the app to keep their existing imports from dataService.ts
// It acts as a facade, which can be a good pattern during refactoring.
export {
  loadTransactions,
  addTransaction,
  deleteTransaction,
  updateTransaction,
} from "./transactions.service";
export type { TransactionUpdatePayload } from "./transactions.service";

export {
  fetchTotalIncomeInRange,
  fetchTotalExpensesInRange,
  fetchTotalDonationsInRange,
  fetchServerTitheBalance,
  fetchServerTitheBalanceAsOf,
  fetchAnalyticsRangeStats,
} from "./analytics.service";
export type {
  ServerIncomeData,
  ServerDonationData,
  TitheBalanceBreakdown,
  AnalyticsRangeStats,
} from "./analytics.service";

export {
  exportDataDesktop,
  importDataDesktop,
  exportDataWeb,
  importDataWeb,
  clearAllData,
} from "./dataManagement.service";

export {
  createRecurringTransaction,
  getRecurringTransactions,
} from "./recurringTransactions.service";
export type { NewRecurringTransaction } from "./recurringTransactions.service";

export {
  getCurrentVersion,
  checkForUpdates,
  downloadAndInstallUpdate,
  getVersionInfo,
  isDesktopPlatform,
  UpdateRelaunchRequiredError,
  isUpdateRelaunchRequiredError,
} from "./updater.service";
export type { AppVersion, UpdateInfo } from "./updater.service";

export {
  fetchAdminDashboardStats,
  fetchAdminMonthlyTrends,
  checkIsAdmin,
  fetchEarliestSystemDate,
} from "./admin.service";
export type {
  AdminDashboardStats,
  AdminUserStats,
  AdminFinanceStats,
  AdminDownloadStats,
  AdminEngagementStats,
  AdminSystemStats,
  MonthlyTrend,
} from "./admin.service";

export {
  getUserCategories,
  clearCategoryCache,
  clearCategoryCacheForType,
  getCategoryCacheVersion,
} from "./categories.service";

export {
  getUserPaymentMethods,
  clearPaymentMethodCache,
  getPaymentMethodCacheVersion,
} from "./paymentMethods.service";

export {
  fetchCategoryBreakdown,
  fetchActiveRecurring,
  fetchAnalyticsBreakdowns,
  fetchDailyHeatmap,
} from "./insights.service";
export type {
  CategoryBreakdownItem,
  CategoryBreakdownResponse,
  CategoryType,
  AnalyticsBreakdownsBundle,
  PaymentMethodBreakdownItem,
  PaymentMethodBreakdownResponse,
  RecurringVsOnetimeItem,
  RecurringVsOnetimeResponse,
  DonationRecipientItem,
  DonationRecipientsResponse,
  DailyHeatmapItem,
  DailyHeatmapResponse,
} from "./insights.service";
