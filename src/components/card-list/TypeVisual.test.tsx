// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { TypeIconChip } from "./TypeVisual";

afterEach(() => cleanup());

describe("TypeIconChip", () => {
  it("renders the type icon when not in selection mode", () => {
    const { container } = render(<TypeIconChip type="income" />);
    expect(container.querySelector("svg")).toBeTruthy();
    expect(screen.queryByTestId("mobile-selection-circle")).not.toBeInTheDocument();
  });

  it("renders an empty muted rounded square when selection mode and unselected", () => {
    const markup = renderToStaticMarkup(
      <TypeIconChip type="income" selectionMode selected={false} />,
    );
    expect(markup).toContain('data-testid="mobile-selection-circle"');
    expect(markup).toContain('data-selected="false"');
    // Matches shadcn Checkbox: rounded-sm + border (1px); color from measured /80.
    expect(markup).toContain("size-[22px]");
    expect(markup).toContain("rounded-sm");
    expect(markup).toContain("border border-muted-foreground/80");
    expect(markup).not.toContain("rounded-full");
    expect(markup).not.toContain("border-2");
    expect(markup).not.toContain("border-primary");
    expect(markup).not.toContain("bg-primary ");
  });

  it("renders a filled primary rounded square with check when selected", () => {
    const markup = renderToStaticMarkup(
      <TypeIconChip type="expense" selectionMode selected />,
    );
    expect(markup).toContain('data-testid="mobile-selection-circle"');
    expect(markup).toContain('data-selected="true"');
    expect(markup).toContain("size-[22px]");
    expect(markup).toContain("rounded-sm");
    expect(markup).toContain("bg-primary");
    expect(markup).toContain("text-primary-foreground");
    // lucide Check path present
    expect(markup).toContain("<svg");
  });
});
