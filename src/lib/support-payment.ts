/** Card-statement name for Ten10 support payments. */
export const SUPPORT_MERCHANT_NAME = "Lactobit Software";

/**
 * Hosted SUMIT page for Ten10 support payments: open amount (30/50/100 presets),
 * one-time or standing order. A successful payment returns to SUPPORT_THANKS_PATH.
 */
export const SUPPORT_PAYMENT_URL = "https://pay.sumit.co.il/18catn5/18d7vrc/c/payment";

/**
 * Previous Takbull checkout. Not linked from the UI. Kept until SUMIT is proven
 * in production, then delete it.
 */
export const LEGACY_TAKBULL_SUPPORT_PAYMENT_URL = "https://paypage.takbull.co.il/6HQlQ";

export const SUPPORT_THANKS_PATH = "/support/thanks";
export const SUPPORT_FAILED_PATH = "/support/failed";
