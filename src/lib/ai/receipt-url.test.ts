import { describe, expect, it } from "vitest";
import { isReceiptUrl } from "./receipt-url";

const project = "https://example-project.supabase.co";
const signed = `${project}/storage/v1/object/sign/intake-artifacts/user/2026/10/file?token=abc`;

describe("isReceiptUrl", () => {
  it("accepts a signed intake-artifacts URL for the project", () => {
    expect(isReceiptUrl(signed, project)).toBe(true);
  });

  it("strips a trailing slash from the project URL before matching", () => {
    expect(isReceiptUrl(signed, `${project}/`)).toBe(true);
  });

  it("rejects non-https project bases", () => {
    expect(isReceiptUrl(
      "http://example-project.supabase.co/storage/v1/object/sign/intake-artifacts/x",
      "http://example-project.supabase.co",
    )).toBe(false);
  });

  it("rejects a different project host", () => {
    expect(isReceiptUrl(
      "https://other.supabase.co/storage/v1/object/sign/intake-artifacts/x",
      project,
    )).toBe(false);
  });

  it("rejects public object URLs and other storage paths", () => {
    expect(isReceiptUrl(`${project}/storage/v1/object/public/intake-artifacts/x`, project)).toBe(false);
    expect(isReceiptUrl(`${project}/storage/v1/object/sign/other-bucket/x`, project)).toBe(false);
    expect(isReceiptUrl(`${project}/storage/v1/object/sign/intake-artifacts`, project)).toBe(false);
  });

  it("rejects empty or unrelated URLs", () => {
    expect(isReceiptUrl("", project)).toBe(false);
    expect(isReceiptUrl("https://example.com/receipt.pdf", project)).toBe(false);
    expect(isReceiptUrl(signed, "")).toBe(false);
  });

  it("requires the intake-artifacts prefix after the signed object path", () => {
    expect(isReceiptUrl(`${project}/storage/v1/object/sign/intake-artifacts-extra/x`, project)).toBe(false);
    expect(isReceiptUrl(`${project}/storage/v1/object/sign/intake-artifacts/`, project)).toBe(true);
  });
});
