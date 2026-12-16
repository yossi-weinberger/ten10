import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { deleteUserRule, disableUserRule, enableUserRule, listUserRules, type UserRule } from "@/lib/ai/user-rules";
import {
  trackAssistantRuleDeleted,
  trackAssistantRuleDisabled,
  trackAssistantRuleEnabled,
} from "@/lib/analytics/assistantSettingsEvents";

/**
 * "Assistant settings" view shown inside the assistant drawer.
 * Built as a list of sections so more settings can be added later; today it has only "Rules".
 */
export function AssistantSettingsView() {
  const { t } = useTranslation(["navigation"]);
  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-4" data-testid="assistant-settings">
      <section aria-labelledby="assistant-settings-rules" className="flex flex-col gap-3">
        <div>
          <h3 id="assistant-settings-rules" className="text-sm font-semibold">
            {t("aiIntake.assistantSettings.rulesTitle")}
          </h3>
          <p className="text-xs text-muted-foreground">{t("aiIntake.assistantSettings.rulesDescription")}</p>
        </div>
        <AssistantRulesList />
      </section>
    </div>
  );
}

function AssistantRulesList() {
  const { t } = useTranslation(["navigation"]);
  const [rules, setRules] = useState<UserRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UserRule | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listUserRules().then((next) => {
      if (cancelled) return;
      setRules(next);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleToggle(rule: UserRule) {
    setBusyId(rule.id);
    setMessage(null);
    if (rule.status === "active") {
      const ok = await disableUserRule(rule.name, rule.type);
      setBusyId(null);
      if (!ok) {
        setMessage(t("aiIntake.assistantSettings.disableFailed"));
        return;
      }
      setRules((current) => current.map((item) => (item.id === rule.id ? { ...item, status: "disabled" } : item)));
      setMessage(t("aiIntake.assistantSettings.disabled"));
      trackAssistantRuleDisabled(rule.id);
      return;
    }
    const ok = await enableUserRule(rule.id);
    setBusyId(null);
    if (!ok) {
      setMessage(t("aiIntake.assistantSettings.enableFailed"));
      return;
    }
    setRules((current) => current.map((item) => (item.id === rule.id ? { ...item, status: "active" } : item)));
    setMessage(t("aiIntake.assistantSettings.enabled"));
    trackAssistantRuleEnabled(rule.id);
  }

  async function handleDelete(rule: UserRule) {
    setPendingDelete(null);
    setBusyId(rule.id);
    setMessage(null);
    const ok = await deleteUserRule(rule.id);
    setBusyId(null);
    if (!ok) {
      setMessage(t("aiIntake.assistantSettings.deleteFailed"));
      return;
    }
    setRules((current) => current.filter((item) => item.id !== rule.id));
    setMessage(t("aiIntake.assistantSettings.deleted"));
    trackAssistantRuleDeleted(rule.id);
  }

  return (
    <>
      {loading ? <p className="text-sm text-muted-foreground">{t("aiIntake.assistantSettings.loading")}</p> : null}
      {!loading && rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("aiIntake.assistantSettings.empty")}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {rules.map((rule) => {
          const active = rule.status === "active";
          const statusLabel = active
            ? t("aiIntake.assistantSettings.statusActive")
            : t("aiIntake.assistantSettings.statusDisabled");
          return (
            <li key={rule.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex min-w-0 items-start gap-2">
                <span
                  aria-hidden
                  data-status={rule.status}
                  className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", active ? "bg-green-600" : "bg-red-600")}
                />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm">
                    {rule.name} · {t(`aiIntake.types.${rule.type}`)}
                  </p>
                  <p className="text-xs text-muted-foreground">{statusLabel}</p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-9"
                  disabled={busyId === rule.id}
                  onClick={() => void handleToggle(rule)}
                >
                  {active ? t("aiIntake.assistantSettings.disable") : t("aiIntake.assistantSettings.enable")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-9 text-destructive"
                  disabled={busyId === rule.id}
                  onClick={() => setPendingDelete(rule)}
                >
                  {t("aiIntake.assistantSettings.delete")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {message ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : null}
      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("aiIntake.assistantSettings.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("aiIntake.assistantSettings.deleteDescription", { name: pendingDelete?.name ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("aiIntake.assistantSettings.deleteCancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) void handleDelete(pendingDelete);
              }}
            >
              {t("aiIntake.assistantSettings.deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
