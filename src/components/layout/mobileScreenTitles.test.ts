import { describe, expect, it } from "vitest";
import { getMobileScreenTitleKey } from "./mobileScreenTitles";

describe("getMobileScreenTitleKey", () => {
  it("shows the About title on a guide article", () => {
    expect(getMobileScreenTitleKey("/about/guides/import")).toBe("about");
    expect(getMobileScreenTitleKey("/about/guides")).toBe("about");
    expect(getMobileScreenTitleKey("/about")).toBe("about");
    expect(getMobileScreenTitleKey("/nope")).toBeUndefined();
  });
});
