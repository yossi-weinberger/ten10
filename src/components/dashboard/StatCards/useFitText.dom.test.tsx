// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fitFontSize, MIN_FIT_FONT_PX, useFitText } from "./useFitText";

/**
 * DOM-level tests for useFitText (RG-20261216-778-001).
 *
 * jsdom has no layout, so the geometry is modelled deterministically from the
 * real preview measurements taken for #778: the amount container is 116px wide
 * at a 320px viewport and 136px at 360px, the mobile base font is 20px, and a
 * normal amount (shekel 12,345) is about 78px wide at 20px.
 */

const BASE_FONT_PX = 20;
const CONTAINER_320 = 116;
const CONTAINER_360 = 136;
const NORMAL = "\u20aa12,345";
const LONG_NEGATIVE = "-\u20aa12,345,678.90";

// Width in px of each character at the base font size (tabular digits).
const SHEKEL_WIDTH_AT_BASE = 12;
const DEFAULT_CHAR_WIDTH_AT_BASE = 11;

function widthAtBase(text: string): number {
  return Array.from(text).reduce(
    (sum, ch) => sum + (ch === "\u20aa" ? SHEKEL_WIDTH_AT_BASE : DEFAULT_CHAR_WIDTH_AT_BASE),
    0,
  );
}

const layout = { containerWidth: CONTAINER_320, widthScale: 1 };

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly observed = new Set<Element>();
  disconnected = false;
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.add(target);
  }
  unobserve(target: Element) {
    this.observed.delete(target);
  }
  disconnect() {
    this.disconnected = true;
    this.observed.clear();
  }
  trigger() {
    this.callback([], this as unknown as ResizeObserver);
  }
}

function Harness({ text, active = true }: { text: string; active?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  useFitText(containerRef, textRef, text, active);
  return (
    <div ref={containerRef} data-testid="amount-container">
      <span ref={textRef} data-testid="amount">
        {text}
      </span>
    </div>
  );
}

function ControlledHarness() {
  const [text, setText] = useState(LONG_NEGATIVE);
  return (
    <>
      <button type="button" onClick={() => setText(NORMAL)}>
        shorten
      </button>
      <Harness text={text} />
    </>
  );
}

function amount(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('[data-testid="amount"]');
  if (!el) throw new Error("amount element not rendered");
  return el;
}

function amountContainer(container: HTMLElement): Element {
  const el = container.querySelector('[data-testid="amount-container"]');
  if (!el) throw new Error("amount container not rendered");
  return el;
}

function inlineFontSize(el: HTMLElement): string {
  return el.style.getPropertyValue("font-size");
}

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const originalClientWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "clientWidth",
);
const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
const originalGetComputedStyle = window.getComputedStyle;
const originalResizeObserver = Object.getOwnPropertyDescriptor(
  globalThis,
  "ResizeObserver",
);

beforeEach(() => {
  layout.containerWidth = CONTAINER_320;
  layout.widthScale = 1;
  FakeResizeObserver.instances = [];

  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.testid === "amount-container" ? layout.containerWidth : 0;
    },
  });

  // The rendered text width scales linearly with the element's font size.
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const own = parseFloat(this.style.fontSize);
    const fontPx = own > 0 ? own : BASE_FONT_PX;
    const width =
      (widthAtBase(this.textContent ?? "") * fontPx * layout.widthScale) / BASE_FONT_PX;
    return {
      width,
      height: 0,
      top: 0,
      left: 0,
      right: width,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
  };

  // jsdom reports "medium" for an unset font-size; report the mobile base size.
  window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
    const style = originalGetComputedStyle.call(window, el, pseudo);
    return new Proxy(style, {
      get(target, prop) {
        if (prop === "fontSize") {
          const inline = (el as HTMLElement).style.fontSize;
          if (inline) return inline;
          return target.fontSize === "" || target.fontSize === "medium"
            ? `${BASE_FONT_PX}px`
            : target.fontSize;
        }
        const value: unknown = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }) as typeof window.getComputedStyle;

  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: FakeResizeObserver,
  });
});

afterEach(() => {
  if (originalClientWidth) {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClientWidth);
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
  }
  HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  window.getComputedStyle = originalGetComputedStyle;
  if (originalResizeObserver) {
    Object.defineProperty(globalThis, "ResizeObserver", originalResizeObserver);
  } else {
    Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
  Reflect.deleteProperty(document, "fonts");
  vi.restoreAllMocks();
});

describe("useFitText DOM behaviour", () => {
  it.each([
    ["320", CONTAINER_320],
    ["360", CONTAINER_360],
  ])("shrinks a long negative amount at a container width matching %s", (_label, width) => {
    layout.containerWidth = width;
    const textWidth = widthAtBase(LONG_NEGATIVE);
    expect(textWidth).toBeGreaterThan(width);

    const { container } = render(<Harness text={LONG_NEGATIVE} />);
    const el = amount(container);

    const expected = fitFontSize(textWidth, width, BASE_FONT_PX);
    expect(expected).toBeLessThan(BASE_FONT_PX);
    expect(expected).toBeGreaterThanOrEqual(MIN_FIT_FONT_PX);
    expect(inlineFontSize(el)).toBe(`${expected}px`);
    // Important priority so the size wins over the important mobile font rules.
    expect(el.style.getPropertyPriority("font-size")).toBe("important");
    // The shrunk text fits the container.
    expect(el.getBoundingClientRect().width).toBeLessThanOrEqual(width);
  });

  it.each([
    ["320", CONTAINER_320],
    ["360", CONTAINER_360],
  ])("keeps a normal amount unchanged at a container width matching %s", (_label, width) => {
    layout.containerWidth = width;
    expect(widthAtBase(NORMAL)).toBeLessThanOrEqual(width);

    const { container } = render(<Harness text={NORMAL} />);
    const el = amount(container);

    expect(inlineFontSize(el)).toBe("");
    expect(el.getAttribute("style")).toBeNull();
  });

  it("removes the hidden measurement copy after measuring", () => {
    const { container } = render(<Harness text={LONG_NEGATIVE} />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(amountContainer(container).children).toHaveLength(1);
  });

  it("restores the default size when the final text becomes short again", () => {
    const { container, getByText } = render(<ControlledHarness />);
    expect(inlineFontSize(amount(container))).not.toBe("");

    act(() => {
      getByText("shorten").click();
    });

    expect(inlineFontSize(amount(container))).toBe("");
  });

  it("does nothing while inactive", () => {
    const { container } = render(<Harness text={LONG_NEGATIVE} active={false} />);
    expect(inlineFontSize(amount(container))).toBe("");
    expect(FakeResizeObserver.instances).toHaveLength(0);
  });

  describe("re-measure", () => {
    it("recomputes the size when the container resizes", () => {
      const { container } = render(<Harness text={LONG_NEGATIVE} />);
      const el = amount(container);
      const textWidth = widthAtBase(LONG_NEGATIVE);
      const at320 = fitFontSize(textWidth, CONTAINER_320, BASE_FONT_PX);
      expect(inlineFontSize(el)).toBe(`${at320}px`);

      const observer = FakeResizeObserver.instances[0];
      expect(observer).toBeDefined();
      expect(observer.observed.has(amountContainer(container))).toBe(true);

      // Wider container (360px viewport): larger, still shrunk size.
      layout.containerWidth = CONTAINER_360;
      act(() => observer.trigger());
      const at360 = fitFontSize(textWidth, CONTAINER_360, BASE_FONT_PX);
      expect(at360).toBeGreaterThan(at320);
      expect(inlineFontSize(el)).toBe(`${at360}px`);

      // Container grows enough for the text to fit: the inline size is removed.
      layout.containerWidth = textWidth + 10;
      act(() => observer.trigger());
      expect(inlineFontSize(el)).toBe("");

      // Container narrows again: the size is recomputed from the base size.
      layout.containerWidth = CONTAINER_320;
      act(() => observer.trigger());
      expect(inlineFontSize(el)).toBe(`${at320}px`);
    });

    it("disconnects the ResizeObserver on unmount", () => {
      const { unmount } = render(<Harness text={LONG_NEGATIVE} />);
      const observer = FakeResizeObserver.instances[0];
      expect(observer.disconnected).toBe(false);
      unmount();
      expect(observer.disconnected).toBe(true);
    });

    it("re-measures after web fonts finish loading", async () => {
      const fonts = deferred();
      Object.defineProperty(document, "fonts", {
        configurable: true,
        value: { ready: fonts.promise },
      });

      const { container } = render(<Harness text={NORMAL} />);
      const el = amount(container);
      expect(inlineFontSize(el)).toBe("");

      // Fonts load wider glyphs, so the previously fitting text now overflows.
      layout.widthScale = 1.6;
      await act(async () => {
        fonts.resolve();
        await fonts.promise;
      });

      const expected = fitFontSize(widthAtBase(NORMAL) * 1.6, CONTAINER_320, BASE_FONT_PX);
      expect(expected).toBeLessThan(BASE_FONT_PX);
      expect(inlineFontSize(el)).toBe(`${expected}px`);
    });

    it("does not re-measure on fonts.ready after unmount", async () => {
      const fonts = deferred();
      Object.defineProperty(document, "fonts", {
        configurable: true,
        value: { ready: fonts.promise },
      });
      const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");

      const { unmount } = render(<Harness text={NORMAL} />);
      unmount();
      const callsAfterUnmount = spy.mock.calls.length;
      await act(async () => {
        fonts.resolve();
        await fonts.promise;
      });
      expect(spy.mock.calls.length).toBe(callsAfterUnmount);
    });
  });
});
