/**
 * The shared Sheet close button uses `focus:` ring styles, so a pointer open
 * paints a ring on Close. Limit the ring to keyboard focus on this sheet only.
 */
export const mobileNavSheetCloseFocusClassName =
  "[&>button:focus:not(:focus-visible)]:shadow-none [&>button:focus:not(:focus-visible)]:ring-0 [&>button:focus:not(:focus-visible)]:ring-offset-0";

/**
 * Radix focuses the first tabbable control that is not a link. In the mobile
 * nav sheet every item except Contact is a link, so Contact would take focus.
 * Keep the Sheet convention and focus the close button, a direct child of the
 * dialog content.
 */
export function focusMobileNavSheetOnOpen(event: Event) {
  event.preventDefault();
  const content = event.currentTarget;
  if (!(content instanceof HTMLElement)) return;

  const closeButton = Array.from(content.children).find(
    (node): node is HTMLButtonElement => node instanceof HTMLButtonElement,
  );
  closeButton?.focus({ preventScroll: true });
}
