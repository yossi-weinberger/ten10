import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PlayCircle } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * A small button that opens the promo film in a dialog: no page height until clicked.
 * Files live in public/videos (web only: vite drops them from the desktop build).
 * Portrait screens get the 9:16 cut, the rest 16:9; English UI gets the English film.
 */
export function PromoVideoButton({
  label,
  onPlay,
  className,
  variant = "outline",
  size,
}: {
  label: string;
  onPlay?: () => void;
  className?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [vertical, setVertical] = useState(false);
  const name = `promo-${i18n.language?.startsWith("en") ? "en" : "he"}${vertical ? "-vertical" : ""}`;

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={cn("gap-2", className)}
        onClick={() => {
          setVertical(window.matchMedia("(orientation: portrait)").matches);
          setOpen(true);
          onPlay?.();
        }}
      >
        <PlayCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={cn(
            "gap-0 overflow-hidden bg-black p-0",
            // The close X sits on the (light) video: make it a dark round button.
            "[&>button]:end-3 [&>button]:top-3 [&>button]:z-10 [&>button]:rounded-full [&>button]:bg-black/60 [&>button]:p-1.5 [&>button]:text-white [&>button]:opacity-100",
            vertical ? "w-[min(92vw,420px,48dvh)] max-w-none" : "max-w-4xl",
          )}
        >
          <DialogTitle className="sr-only">{label}</DialogTitle>
          {open && (
            <video
              key={name}
              src={`${import.meta.env.BASE_URL}videos/${name}.mp4`}
              poster={`${import.meta.env.BASE_URL}videos/${name}.jpg`}
              className={cn(
                "block w-full",
                vertical ? "aspect-[9/16]" : "aspect-video",
              )}
              controls
              autoPlay
              playsInline
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
