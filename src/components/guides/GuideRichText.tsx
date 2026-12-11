import { FormattedText } from "@/components/halacha/FormattedText";
import { cn } from "@/lib/utils";

const BULLET = "• ";

/**
 * Guide body text from guides.json: blocks split by a blank line; a block whose lines all start
 * with "• " is a list. Inline **bold** comes from FormattedText (trusted locale content only).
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
                <FormattedText as="li" key={lineIndex}>
                  {line.slice(BULLET.length)}
                </FormattedText>
              ))}
            </ul>
          );
        }
        return (
          <FormattedText as="p" key={blockIndex}>
            {block}
          </FormattedText>
        );
      })}
    </div>
  );
}
