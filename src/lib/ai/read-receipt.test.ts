import { beforeEach, describe, expect, it, vi } from "vitest";
import { RECEIPT_MAX_BASE64_CHARS, RECEIPT_MAX_BYTES } from "../../../supabase/functions/_shared/ai/receipt-draft.ts";

const { invoke, aiCallsAllowed, blobToBase64, claimBetaConsentRequired } = vi.hoisted(() => ({
  invoke: vi.fn(),
  aiCallsAllowed: vi.fn(() => true),
  blobToBase64: vi.fn<(blob: Blob) => Promise<string>>(),
  claimBetaConsentRequired: vi.fn<(error: unknown, data: unknown) => Promise<boolean>>(),
}));

vi.mock("@/lib/supabaseClient", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/lib/ai/flags", () => ({ aiCallsAllowed }));
vi.mock("@/lib/ai/blob-base64", () => ({ blobToBase64 }));
vi.mock("@/lib/ai/beta-consent-required", () => ({ claimBetaConsentRequired }));

import { readReceiptImage } from "./read-receipt";

const ARTIFACT_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function jpegFile(size = 64, name = "receipt.jpg"): File {
  return new File([new Uint8Array(size)], name, { type: "image/jpeg" });
}

function pdfFile(size = 64): File {
  return new File([new Uint8Array(size)], "receipt.pdf", { type: "application/pdf" });
}

function receiptPayload(over: Record<string, unknown> = {}) {
  return {
    draft: {
      description: "בית כנסת",
      date: "2026-10-18",
      amount: 180,
      currency: "ILS",
    },
    artifact_id: ARTIFACT_ID,
    ...over,
  };
}

describe("readReceiptImage", () => {
  beforeEach(() => {
    invoke.mockReset();
    aiCallsAllowed.mockReset();
    blobToBase64.mockReset();
    claimBetaConsentRequired.mockReset();
    aiCallsAllowed.mockReturnValue(true);
    blobToBase64.mockResolvedValue("dGVzdA==");
    claimBetaConsentRequired.mockResolvedValue(false);
    invoke.mockResolvedValue({ data: receiptPayload(), error: null });
  });

  it("returns UNAVAILABLE when AI calls are disabled", async () => {
    aiCallsAllowed.mockReturnValue(false);
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "UNAVAILABLE" });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("rejects an unsupported media type as UNREADABLE", async () => {
    const file = new File([new Uint8Array(8)], "note.txt", { type: "text/plain" });
    await expect(readReceiptImage(file)).resolves.toEqual({ ok: false, reason: "UNREADABLE" });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("rejects an oversized PDF without calling the edge function", async () => {
    await expect(readReceiptImage(pdfFile(RECEIPT_MAX_BYTES + 1))).resolves.toEqual({
      ok: false,
      reason: "TOO_LARGE",
    });
    expect(invoke).not.toHaveBeenCalled();
    expect(blobToBase64).not.toHaveBeenCalled();
  });

  it("rejects an oversized image when shrink is unavailable in this environment", async () => {
    await expect(readReceiptImage(jpegFile(RECEIPT_MAX_BYTES + 1))).resolves.toEqual({
      ok: false,
      reason: "TOO_LARGE",
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("returns UNREADABLE when base64 encoding fails", async () => {
    blobToBase64.mockResolvedValue("");
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "UNREADABLE" });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("returns TOO_LARGE when base64 exceeds the shared ceiling and shrink cannot help", async () => {
    blobToBase64.mockResolvedValue("x".repeat(RECEIPT_MAX_BASE64_CHARS + 1));
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "TOO_LARGE" });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("invokes ai-read-receipt with media type, base64, timezone, and optional currency", async () => {
    const result = await readReceiptImage(jpegFile(), "USD");
    expect(result).toEqual({
      ok: true,
      route: "receipt",
      fields: {
        description: "בית כנסת",
        date: "2026-10-18",
        checkDate: false,
        amount: 180,
        currency: "ILS",
        kind: "receipt",
        ruleName: null,
        ruledType: null,
      },
      artifactId: ARTIFACT_ID,
    });
    expect(invoke).toHaveBeenCalledWith("ai-read-receipt", {
      body: {
        media_type: "image/jpeg",
        data: "dGVzdA==",
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        default_currency: "USD",
      },
    });
  });

  it("omits default_currency when the caller did not supply one", async () => {
    await readReceiptImage(jpegFile());
    const body = invoke.mock.calls[0][1].body as Record<string, unknown>;
    expect(body).not.toHaveProperty("default_currency");
  });

  it("accepts png and webp images", async () => {
    for (const type of ["image/png", "image/webp"] as const) {
      invoke.mockClear();
      const file = new File([new Uint8Array(16)], "receipt", { type });
      await expect(readReceiptImage(file)).resolves.toMatchObject({ ok: true, route: "receipt" });
      expect(invoke.mock.calls[0][1].body.media_type).toBe(type);
    }
  });

  it("maps several_receipts and statement routes without fields", async () => {
    invoke.mockResolvedValue({
      data: { draft: { kind: "several_receipts" } },
      error: null,
    });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: true, route: "several_receipts" });

    invoke.mockResolvedValue({
      data: { draft: { kind: "statement" } },
      error: null,
    });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: true, route: "statement" });
  });

  it("returns UNREADABLE when the draft cannot be parsed", async () => {
    invoke.mockResolvedValue({
      data: { draft: { description: "x", amount: 10, currency: "ILS", date: "2026-10-18" } },
      error: null,
    });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "UNREADABLE" });
  });

  it("maps server reason strings onto client failure reasons", async () => {
    for (const [reason, expected] of [
      ["too_large", "TOO_LARGE"],
      ["unavailable", "UNAVAILABLE"],
      ["unreadable", "UNREADABLE"],
    ] as const) {
      invoke.mockResolvedValue({ data: { reason }, error: null });
      await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: expected });
    }
  });

  it("surfaces a usage limit from the payload", async () => {
    invoke.mockResolvedValue({
      data: { reason: "daily_limit", resets_at: "2026-10-19T00:00:00.000Z" },
      error: null,
    });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({
      ok: false,
      reason: "LIMIT",
      limit: { kind: "daily_limit", resetsAt: "2026-10-19T00:00:00.000Z" },
    });
  });

  it("returns BETA_CONSENT when the consent claimer matches", async () => {
    claimBetaConsentRequired.mockResolvedValue(true);
    invoke.mockResolvedValue({ data: null, error: { message: "forbidden" } });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "BETA_CONSENT" });
  });

  it("returns UNAVAILABLE for invoke errors or a non-object payload", async () => {
    invoke.mockResolvedValue({ data: null, error: { message: "network" } });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "UNAVAILABLE" });

    invoke.mockResolvedValue({ data: "not-json", error: null });
    await expect(readReceiptImage(jpegFile())).resolves.toEqual({ ok: false, reason: "UNAVAILABLE" });
  });

  it("keeps a null artifact id when the server sent none or a bad value", async () => {
    invoke.mockResolvedValue({ data: receiptPayload({ artifact_id: null }), error: null });
    await expect(readReceiptImage(jpegFile())).resolves.toMatchObject({
      ok: true,
      artifactId: null,
    });

    invoke.mockResolvedValue({ data: receiptPayload({ artifact_id: "not-an-id" }), error: null });
    await expect(readReceiptImage(jpegFile())).resolves.toMatchObject({
      ok: true,
      artifactId: null,
    });
  });

  it("normalizes a valid artifact id to lowercase", async () => {
    invoke.mockResolvedValue({
      data: receiptPayload({ artifact_id: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE" }),
      error: null,
    });
    await expect(readReceiptImage(jpegFile())).resolves.toMatchObject({
      ok: true,
      artifactId: ARTIFACT_ID,
    });
  });
});
