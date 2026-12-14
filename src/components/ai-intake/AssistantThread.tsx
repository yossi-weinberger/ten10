import { useRef, type ReactNode } from "react";
import { ArrowDown, BookOpen, ChartColumn, FileText, Mic, Receipt, Repeat, Scale } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { PH_SENSITIVE_PROPS } from "@/lib/analytics/posthog-masking";
import { cn } from "@/lib/utils";
import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Message, MessageAvatar, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { BASE_TYPE_TINT } from "@/components/forms/transaction-form-parts/transaction-type-visuals";
import { AssistantMark } from "./AssistantMark";
import { KIND_TINT } from "./blocks/card-style";
import type { SavedFooter } from "./blocks/SavedLine";
import { blockListVariants, fieldVariants, greetingKey, turnVariants } from "./assistant-motion";
import type { AssistantTurn, ReplyBlock, UserTurn } from "./assistant-reply-view";
import { ReplyBlockView, type ReplyHandlers } from "./ReplyBlockView";

/**
 * Assistant replies that are plain text or a question with chips. Everything else
 * (draft, answer, halacha, inspiration, rule, rabbi and duplicate cards, receipts, undo) stays as it is.
 */
const ASSISTANT_TEXT_KINDS: ReadonlySet<ReplyBlock["kind"]> = new Set<ReplyBlock["kind"]>([
  "intent",
  "askIntent",
  "askFamily",
  "nameMissing",
  "dataNotice",
  "askType",
  "askSpecial",
  "askAmount",
  "status",
]);

/**
 * A question whose chips are the only way on (askFamily) renders nothing once its turn is
 * history, because ChoiceRow returns null when disabled. Don't leave an empty bubble around it.
 * A past askIntent keeps its question text instead (see HistoryAskIntent).
 */
function rendersInHistory(block: ReplyBlock, interactive: boolean): boolean {
  if (interactive) return true;
  return block.kind !== "askFamily";
}

/** A past askIntent keeps its question text as a normal assistant bubble, without the choice chips. */
function HistoryAskIntent() {
  const { t } = useTranslation("navigation");
  return <p className="text-sm font-medium">{t("aiIntake.askIntent")}</p>;
}

/** An assistant text reply, on the logical end side (left in Hebrew, right in English), in the outline bubble so it differs from the user's filled one. */
function AssistantBubble({ children }: { children: ReactNode }) {
  return (
    <Bubble align="end" variant="outline" data-speaker="assistant" className="max-w-[85%]">
      <BubbleContent dir="auto" className="text-start">{children}</BubbleContent>
    </Bubble>
  );
}

/** One chip per capability, its icon tinted like the cards it leads to. "receipt" opens the file picker; the others send their text. */
const SUGGESTIONS = [
  { key: "transaction", icon: FileText, tint: BASE_TYPE_TINT.expense },
  { key: "receipt", icon: Receipt, tint: KIND_TINT.neutral },
  { key: "voice", icon: Mic, tint: KIND_TINT.neutral },
  { key: "question", icon: ChartColumn, tint: KIND_TINT.knowledge },
  { key: "halacha", icon: BookOpen, tint: KIND_TINT.knowledge },
  { key: "recurring", icon: Repeat, tint: BASE_TYPE_TINT.donation },
  { key: "rule", icon: Scale, tint: KIND_TINT.knowledge },
] as const;

/**
 * A saved draft or standing order shows the turn's status, undo and receipt on its own last line.
 * Returns the saved card's index (-1 when there is none) and that line.
 */
function savedCardFooter(blocks: ReplyBlock[], interactive: boolean, handlers: ReplyHandlers): { at: number; footer?: SavedFooter } {
  const at = blocks.findIndex((block) => (block.kind === "draft" && block.view.locked) || (block.kind === "recurring" && block.card.saved));
  if (at < 0) return { at };
  let status: SavedFooter["status"] = null;
  let undo = false;
  let receiptId: string | null = null;
  blocks.forEach((block, index) => {
    if (block.kind === "receipt") receiptId = block.artifactId;
    if (index <= at) return;
    if (block.kind === "status") status = block.status;
    if (block.kind === "undo") undo = true;
  });
  const artifactId: string | null = receiptId;
  return {
    at,
    footer: {
      status,
      onOpenReceipt: artifactId ? () => handlers.onOpenReceipt(artifactId) : undefined,
      onUndo: interactive && undo ? handlers.onUndo : undefined,
      undoing: handlers.undoing,
    },
  };
}

/**
 * Whether a reply block puts anything on screen, mirroring the skips in the block list below.
 * A history reply with no visible block at all (for example a past askFamily) gets no row, so no orphan avatar.
 */
function blockVisible(
  blocks: ReplyBlock[],
  index: number,
  interactive: boolean,
  savedAt: number,
  transcribing: boolean,
): boolean {
  const block = blocks[index]!;
  if (savedAt >= 0 && (block.kind === "receipt" || (index > savedAt && (block.kind === "status" || block.kind === "undo")))) return false;
  if (block.kind === "undo" && (blocks[index - 1]?.kind === "status" || !interactive)) return false;
  if (block.kind === "thinking" && block.phase === "voice" && transcribing) return false;
  if (!interactive && block.kind === "askFamily") return false;
  return true;
}

function hasReplyContent(turn: { blocks: ReplyBlock[]; interactive: boolean }, savedAt: number, transcribing: boolean): boolean {
  return turn.blocks.some((_, index) => blockVisible(turn.blocks, index, turn.interactive, savedAt, transcribing));
}

function UserBubble({ turn, scanning }: { turn: UserTurn; scanning: boolean }) {
  if (turn.kind === "receipt") {
    return (
      <Attachment orientation="vertical" className="relative overflow-hidden">
        <AttachmentMedia variant={turn.previewUrl ? "image" : "icon"}>
          {turn.previewUrl ? <img src={turn.previewUrl} alt={turn.fileName} className="ph-no-capture" /> : <FileText aria-hidden />}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle className="ph-mask ph-sensitive" data-ph-mask="">{turn.fileName}</AttachmentTitle>
        </AttachmentContent>
        {scanning ? (
          <span className="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-primary/20 animate-receipt-scan motion-reduce:hidden" />
        ) : null}
      </Attachment>
    );
  }
  return (
    // The user's bubble sits on the logical start side (right in Hebrew, left in English).
    <Bubble align="start" variant="default" data-speaker="user" className="max-w-[85%]">
      <BubbleContent dir="auto" {...PH_SENSITIVE_PROPS}>
        {turn.kind === "voice" ? <Mic className="me-1 inline size-3.5" aria-hidden /> : null}
        {turn.text}
      </BubbleContent>
    </Bubble>
  );
}

export function AssistantThread({
  history,
  active,
  activeBlocks,
  interactiveActive,
  transcribing = false,
  disabled = false,
  onSuggestion,
  onReceipt,
  onVoice,
  opening,
  handlers,
  limitInfo,
}: {
  history: AssistantTurn[];
  limitInfo?: import("@/lib/ai/limit-reason").LimitInfo | null;
  active: UserTurn | null;
  activeBlocks: ReplyBlock[];
  interactiveActive: boolean;
  transcribing?: boolean;
  /** Empty-state suggestion chips. The drawer passes this from the consent gate. */
  disabled?: boolean;
  onSuggestion: (text: string) => void;
  onReceipt?: (file: File) => void;
  onVoice?: () => void;
  /** The greeting's first name and a line from the user's data. Missing parts fall back to the generic text. */
  opening?: { name: string | null; line?: string };
  handlers: ReplyHandlers;
}) {
  const { t } = useTranslation("navigation");
  const reduce = useReducedMotion();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const hello = t(`aiIntake.greeting.${greetingKey(new Date().getHours())}`);
  const greeting = opening?.name ? t("aiIntake.greetingNamed", { greeting: hello, name: opening.name }) : hello;
  // The opening stays the first message of the conversation, on the assistant's logical end side, with the assistant's avatar.
  const intro = (
    <div className="flex w-full shrink-0 flex-row-reverse items-end gap-2" data-slot="assistant-intro">
      <MessageAvatar className="bg-transparent">
        <AssistantMark />
      </MessageAvatar>
      <AssistantBubble>
        <EmptyHeader className="max-w-none items-start gap-1 text-start">
          <EmptyTitle {...(opening?.name ? PH_SENSITIVE_PROPS : {})} className={cn("text-base", opening?.name && PH_SENSITIVE_PROPS.className)}>{greeting}</EmptyTitle>
          <EmptyDescription {...(opening?.line ? PH_SENSITIVE_PROPS : {})} className={cn("text-foreground", opening?.line && PH_SENSITIVE_PROPS.className)}>{opening?.line ?? t("aiIntake.emptyDescription")}</EmptyDescription>
        </EmptyHeader>
      </AssistantBubble>
    </div>
  );
  if (history.length === 0 && !active) {
    return (
      // Scrolls; auto margins center it but keep the top reachable when the screen is short or the keyboard is open.
      <Empty className="h-full min-h-0 justify-start gap-4 overflow-y-auto border-0 p-4 md:p-6">
        {/* No mark here: the panel's header already shows it. */}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onReceipt?.(file);
            event.target.value = "";
          }}
        />
        <div className="mt-auto mb-0 shrink-0 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.filter(({ key }) => key !== "receipt" || onReceipt).map(({ key, icon: Icon, tint }, index) => (
            <motion.div
              key={key}
              initial={reduce ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : index * 0.04, duration: 0.22 }}
            >
              <button
                type="button"
                disabled={disabled}
                className="inline-flex h-11 min-h-11 items-center gap-1.5 rounded-full border bg-card pe-3 ps-1 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                onClick={() => {
                  if (disabled) return;
                  if (key === "receipt") fileRef.current?.click();
                  else if (key === "voice") onVoice?.();
                  else onSuggestion(t(`aiIntake.suggestions.${key}`));
                }}
              >
                <span className={`inline-flex size-6 items-center justify-center rounded-full ${tint}`}>
                  <Icon className="size-3.5" aria-hidden />
                </span>
                {t(`aiIntake.suggestions.${key}`)}
              </button>
            </motion.div>
          ))}
        </div>
        {/* The opening reads as the assistant's first chat message: below the chips, on the physical left. */}
        {intro}
      </Empty>
    );
  }

  const turns: Array<{ id: string; user: UserTurn; blocks: ReplyBlock[]; interactive: boolean; fresh: boolean }> = [
    ...history.map((turn) => ({ ...turn, interactive: false, fresh: false })),
    ...(active ? [{ id: "active", user: active, blocks: activeBlocks, interactive: interactiveActive, fresh: true }] : []),
  ];

  return (
    <MessageScrollerProvider autoScroll>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent className="gap-6 px-4 py-4" role="log" aria-live="polite">
            {intro}
            {turns.map((turn) => {
              const scanning = turn.fresh && turn.blocks.some((block) => block.kind === "thinking" && block.phase === "receipt");
              const saved = savedCardFooter(turn.blocks, turn.interactive, handlers);
              return (
                <motion.div
                  key={turn.id}
                  className="flex flex-col gap-3"
                  variants={reduce ? undefined : turnVariants}
                  initial={reduce || !turn.fresh ? false : "initial"}
                  animate="animate"
                >
                  <MessageScrollerItem messageId={turn.id} scrollAnchor>
                    <Message>
                      <MessageContent>
                        <UserBubble turn={turn.user} scanning={scanning} />
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                  {turn.blocks.length > 0 && hasReplyContent(turn, saved.at, transcribing) ? (
                    <MessageScrollerItem messageId={`${turn.id}-reply`}>
                      {/* flex-row-reverse puts the avatar on the logical end side, next to the assistant's bubbles, in both languages. */}
                      <Message className="flex-row-reverse">
                        {/* The avatar shows at every width, phones included. */}
                        <MessageAvatar className="bg-transparent">
                          <AssistantMark />
                        </MessageAvatar>
                        <MessageContent>
                          <motion.div
                            className="flex flex-col gap-2.5"
                            variants={reduce ? undefined : blockListVariants}
                            initial={reduce || !turn.fresh ? false : "initial"}
                            animate="animate"
                          >
                            {turn.blocks.map((block, index) => {
                              // These live on the saved card's last line.
                              if (saved.at >= 0 && (block.kind === "receipt" || (index > saved.at && (block.kind === "status" || block.kind === "undo")))) return null;
                              // Elsewhere, "Saved" and its undo share one row.
                              if (block.kind === "undo" && turn.blocks[index - 1]?.kind === "status") return null;
                              // Hide voice transcription skeleton when composer shows processing animation
                              if (block.kind === "thinking" && block.phase === "voice" && transcribing) return null;
                              const next = turn.blocks[index + 1];
                              const undo = block.kind === "status" && next?.kind === "undo" && turn.interactive ? next : null;
                              const view = (
                                <ReplyBlockView
                                  block={block}
                                  interactive={turn.interactive}
                                  handlers={handlers}
                                  footer={index === saved.at ? saved.footer : undefined}
                                  limitInfo={limitInfo}
                                />
                              );
                              return (
                                <motion.div
                                  key={`${block.kind}-${index}`}
                                  variants={reduce ? undefined : fieldVariants}
                                  // A flex column, so the bubble's align="end" (align-self) applies and replies sit on the logical end side.
                                  className={undo ? "flex flex-wrap items-center justify-between gap-2" : "flex flex-col"}
                                >
                                  {block.kind === "askIntent" && !turn.interactive ? (
                                    <AssistantBubble>
                                      <HistoryAskIntent />
                                    </AssistantBubble>
                                  ) : ASSISTANT_TEXT_KINDS.has(block.kind) && rendersInHistory(block, turn.interactive) ? (
                                    <AssistantBubble>{view}</AssistantBubble>
                                  ) : (
                                    view
                                  )}
                                  {undo ? <ReplyBlockView block={undo} interactive={turn.interactive} handlers={handlers} limitInfo={limitInfo} /> : null}
                                </motion.div>
                              );
                            })}
                          </motion.div>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  ) : null}
                </motion.div>
              );
            })}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton aria-label={t("aiIntake.scrollToLatest")}>
          <ArrowDown aria-hidden />
        </MessageScrollerButton>
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
