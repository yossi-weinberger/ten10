// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuideRichText } from "./GuideRichText";

describe("GuideRichText", () => {
  it("renders paragraphs, bullet lists and bold text", () => {
    const { container } = render(
      <GuideRichText text={"פסקה **מודגשת**.\n\n• אחד\n• שניים\n\nסוף."} />
    );
    expect(container.querySelectorAll("p")).toHaveLength(2);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "אחד",
      "שניים",
    ]);
    expect(screen.getByText("מודגשת").tagName).toBe("STRONG");
  });

  it("keeps a block with a non-bullet line as a paragraph", () => {
    const { container } = render(<GuideRichText text={"כותרת\n• לא רשימה"} />);
    expect(container.querySelector("ul")).toBeNull();
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });
});
