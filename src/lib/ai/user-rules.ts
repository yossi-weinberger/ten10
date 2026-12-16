import { supabase } from "@/lib/supabaseClient";
import { aiCallsAllowed } from "@/lib/ai/flags";
import type { ActiveUserRule, RuleActionType } from "@/lib/ai/classify-intake";

export async function listActiveUserRules(): Promise<ActiveUserRule[]> {
  if (!aiCallsAllowed()) return [];
  const { data, error } = await supabase.rpc("list_ai_user_rules");
  if (error || !Array.isArray(data)) return [];
  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as { name?: unknown; type?: unknown };
    if (typeof record.name !== "string" || typeof record.type !== "string") return [];
    if (
      record.type !== "exempt-income" &&
      record.type !== "recognized-expense" &&
      record.type !== "non_tithe_donation"
    ) {
      return [];
    }
    return [{ name: record.name, type: record.type }];
  });
}

export type UserRuleStatus = "active" | "disabled";

export interface UserRule extends ActiveUserRule {
  id: string;
  status: UserRuleStatus;
}

function isRuleType(value: unknown): value is RuleActionType {
  return value === "exempt-income" || value === "recognized-expense" || value === "non_tithe_donation";
}

/** The user's active and disabled rules, each with its id. */
export async function listUserRules(): Promise<UserRule[]> {
  if (!aiCallsAllowed()) return [];
  const { data, error } = await supabase.rpc("list_ai_user_rules_all");
  if (error || !Array.isArray(data)) return [];
  return data.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as { id?: unknown; name?: unknown; type?: unknown; status?: unknown };
    if (typeof record.id !== "string" || typeof record.name !== "string") return [];
    if (!isRuleType(record.type)) return [];
    if (record.status !== "active" && record.status !== "disabled") return [];
    return [{ id: record.id, name: record.name, type: record.type, status: record.status }];
  });
}

export async function enableUserRule(ruleId: string): Promise<boolean> {
  if (!aiCallsAllowed()) return false;
  const { data, error } = await supabase.rpc("enable_ai_user_rule", { p_rule_id: ruleId });
  if (error || !data || typeof data !== "object") return false;
  return (data as { enabled?: boolean }).enabled === true;
}

/** Hard delete: the rule is removed completely. */
export async function deleteUserRule(ruleId: string): Promise<boolean> {
  if (!aiCallsAllowed()) return false;
  const { data, error } = await supabase.rpc("delete_ai_user_rule", { p_rule_id: ruleId });
  if (error || !data || typeof data !== "object") return false;
  return (data as { deleted?: boolean }).deleted === true;
}

export async function approveUserRule(
  name: string,
  type: RuleActionType,
  effectiveFrom: string,
): Promise<boolean> {
  if (!aiCallsAllowed()) return false;
  const { error } = await supabase.rpc("approve_ai_user_rule", {
    p_name: name,
    p_type: type,
    p_effective_from: effectiveFrom,
  });
  return !error;
}

export async function disableUserRule(name: string, type: RuleActionType): Promise<boolean> {
  if (!aiCallsAllowed()) return false;
  const { data, error } = await supabase.rpc("disable_ai_user_rule", {
    p_name: name,
    p_type: type,
  });
  if (error || !data || typeof data !== "object") return false;
  return (data as { disabled?: boolean }).disabled === true;
}
