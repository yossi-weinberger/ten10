import { describe, expect, it } from "vitest";
import {
  HALACHA_MOBILE_TOC_STICKY_CLASS,
  HALACHA_SECTION_SCROLL_MT_CLASS,
} from "./HalachaPageWithVerticalTabs";

describe("HalachaPageWithVerticalTabs mobile TOC offset", () => {
  it("sticks the TOC below --mobile-topbar-h on max-md and mobile-landscape", () => {
    expect(HALACHA_MOBILE_TOC_STICKY_CLASS).toContain(
      "max-md:top-[var(--mobile-topbar-h,52px)]"
    );
    expect(HALACHA_MOBILE_TOC_STICKY_CLASS).toContain(
      "mobile-landscape:top-[var(--mobile-topbar-h,52px)]"
    );
    // Landscape phones can be >= md width; keep sticky so the top offset applies.
    expect(HALACHA_MOBILE_TOC_STICKY_CLASS).toContain("mobile-landscape:!sticky");
    expect(HALACHA_MOBILE_TOC_STICKY_CLASS).toContain("md:static");
  });

  it("uses top-bar + measured TOC height for mobile section scroll-margin", () => {
    expect(HALACHA_SECTION_SCROLL_MT_CLASS).toContain(
      "max-md:scroll-mt-[calc(var(--mobile-topbar-h,52px)+var(--halacha-mobile-toc-h,15.5rem))]"
    );
    expect(HALACHA_SECTION_SCROLL_MT_CLASS).toContain(
      "mobile-landscape:scroll-mt-[calc(var(--mobile-topbar-h,52px)+var(--halacha-mobile-toc-h,15.5rem))]"
    );
    expect(HALACHA_SECTION_SCROLL_MT_CLASS).toContain("scroll-mt-[155px]");
    expect(HALACHA_SECTION_SCROLL_MT_CLASS).toContain("--halacha-mobile-toc-h");
  });

  it("does not keep the old floating menu w-7 spacer in the sticky class", () => {
    expect(HALACHA_MOBILE_TOC_STICKY_CLASS).not.toContain("w-7");
  });
});
