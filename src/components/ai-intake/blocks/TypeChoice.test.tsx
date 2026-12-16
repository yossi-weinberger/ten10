// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TypeChoice } from "./TypeChoice";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "he", dir: () => "rtl" } }),
}));

describe("TypeChoice", () => {
  afterEach(() => cleanup());

  it("still renders the type chips for recurring and multi-draft usage, which does not pass hideChips", () => {
    render(<TypeChoice receipt={null} disabled onChoose={vi.fn()} />);
    for (const type of ["expense", "income", "donation"]) {
      expect(screen.getByRole("button", { name: "aiIntake.types." + type })).toBeInTheDocument();
    }
  });

  it("still renders the compact chips used inside a multi-draft row", () => {
    render(<TypeChoice receipt={null} compact disabled={false} onChoose={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });
});
