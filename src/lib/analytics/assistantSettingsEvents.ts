import { trackProductEvent } from "./productAnalytics";

export function trackAssistantSettingsOpened() {
  trackProductEvent("assistant_settings_opened");
}

export function trackAssistantRuleDisabled(ruleId: string) {
  trackProductEvent("assistant_rule_disabled", { rule_id: ruleId });
}

export function trackAssistantRuleEnabled(ruleId: string) {
  trackProductEvent("assistant_rule_enabled", { rule_id: ruleId });
}

export function trackAssistantRuleDeleted(ruleId: string) {
  trackProductEvent("assistant_rule_deleted", { rule_id: ruleId });
}
