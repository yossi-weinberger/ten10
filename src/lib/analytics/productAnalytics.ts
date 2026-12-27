import posthog from "posthog-js";
import {
  getEnvironmentType,
  isPostHogSupported,
} from "@/lib/analytics/posthogClient";

export type ProductAnalyticsEvent =
  | "transaction_created"
  | "transaction_updated"
  | "transaction_deleted"
  | "transaction_validation_failed"
  | "add_transaction_form_opened"
  | "add_transaction_form_abandoned"
  | "recurring_obligation_created"
  | "recurring_obligation_updated"
  | "recurring_obligation_paused"
  | "recurring_obligation_resumed"
  | "recurring_obligation_deleted"
  | "analytics_opened"
  | "analytics_summary_ready"
  | "analytics_range_applied"
  | "analytics_detail_opened"
  | "analytics_return_restored"
  | "analytics_export_result"
  | "analytics_answer_feedback"
  | "analytics_date_range_changed"
  | "analytics_pdf_exported"
  | "transaction_import_started"
  | "transaction_import_file_picked"
  | "transaction_import_parse_error"
  | "transaction_import_mapping_blocked"
  | "transaction_import_mapping_completed"
  | "transaction_import_completed"
  | "transaction_import_failed"
  | "signup_completed"
  | "login_completed"
  | "auth_error"
  | "login_learn_more_clicked"
  | "logout_completed"
  | "password_reset_requested"
  | "terms_accepted"
  | "transactions_exported"
  | "settings_changed"
  | "reminder_preference_changed"
  | "category_created"
  | "contact_form_submitted"
  | "onboarding_offered"
  | "onboarding_started"
  | "onboarding_step_viewed"
  | "onboarding_step_completed"
  | "onboarding_skipped"
  | "onboarding_completed"
  | "onboarding_restarted"
  | "guides_hub_viewed"
  | "guide_viewed"
  | "form_help_clicked"
  | "guide_cta_clicked"
  | "guide_video_played"
  | "ai_inspiration_shown"
  | "assistant_settings_opened"
  | "assistant_rule_disabled"
  | "assistant_rule_enabled"
  | "assistant_rule_deleted"
  | "ai_turn_started"
  | "ai_turn_failed"
  | "ai_draft_cancelled"
  | "ai_draft_corrected"
  | "ai_question_reasked";

type ProductAnalyticsProperties = Record<
  string,
  string | number | boolean | null | undefined | string[]
>;

export function trackProductEvent(
  event: ProductAnalyticsEvent,
  properties: ProductAnalyticsProperties = {}
) {
  if (!isPostHogSupported()) return;
  // Same rule as capturePostHogEvent: only the production host reports events.
  if (getEnvironmentType() !== "prod") return;

  posthog.capture(event, {
    platform: "web",
    ...properties,
  });
}
