import { useTranslation } from "react-i18next";
import {
  ListChecks,
  MessageCircleQuestion,
  PenLine,
  Repeat,
  type LucideIcon,
} from "lucide-react";

/** Action types the assistant supports, in the order of the article's sections. */
const ACTIONS: { id: "record" | "questions" | "recurring" | "rules"; icon: LucideIcon }[] = [
  { id: "record", icon: PenLine },
  { id: "questions", icon: MessageCircleQuestion },
  { id: "recurring", icon: Repeat },
  { id: "rules", icon: ListChecks },
];

/** Top of the ai-chat guide: what you can do with the smart assistant, one icon per action. */
export function AssistantActionsOverview() {
  const { t } = useTranslation("guides");
  const key = "articles.ai-chat.overview";
  return (
    <section
      aria-labelledby="guide-ai-chat-overview"
      className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-800 dark:bg-emerald-950/20"
    >
      <h2
        id="guide-ai-chat-overview"
        className="text-base font-semibold leading-tight text-foreground"
      >
        {t(`${key}.title`)}
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {ACTIONS.map(({ id, icon: Icon }) => (
          <li
            key={id}
            className="flex items-center gap-3 rounded-lg border bg-card p-3 text-start"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="text-sm leading-snug text-foreground/90">
              {t(`${key}.items.${id}`)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
