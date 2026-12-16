import { Fragment, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { FormattedText } from "@/components/halacha/FormattedText";
import { cn } from "@/lib/utils";

const BULLET = "• ";
/** `[label](/path?query)`: an in-app link. Only paths that start with "/" (locale content). */
const LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;

/** Text with **bold** and in-app [links](/path); the router keeps `?s=`/`?tab=` as search. */
function InlineText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, label, href] = match;
    const index = match.index ?? 0;
    if (index > last) {
      parts.push(
        <FormattedText key={last}>{text.slice(last, index)}</FormattedText>,
      );
    }
    const url = new URL(href, "http://app");
    parts.push(
      <Link
        key={index}
        to={url.pathname as never}
        search={Object.fromEntries(url.searchParams) as never}
        className="font-medium text-primary underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
      </Link>,
    );
    last = index + whole.length;
  }
  if (last < text.length) {
    parts.push(<FormattedText key={last}>{text.slice(last)}</FormattedText>);
  }
  return <Fragment>{parts}</Fragment>;
}

/**
 * Guide body text from guides.json: blocks split by a blank line; a block whose lines all start
 * with "• " is a list. Inline **bold** comes from FormattedText (trusted locale content only),
 * and `[label](/path)` becomes an in-app link.
 */
export function GuideRichText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim() !== "");

  return (
    <div className={cn("space-y-3 leading-relaxed", className)}>
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n");
        if (lines.every((line) => line.startsWith(BULLET))) {
          return (
            <ul key={blockIndex} className="list-disc space-y-1.5 ps-5">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  <InlineText text={line.slice(BULLET.length)} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={blockIndex}>
            <InlineText text={block} />
          </p>
        );
      })}
    </div>
  );
}
