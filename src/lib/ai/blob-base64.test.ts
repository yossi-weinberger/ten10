import { afterEach, describe, expect, it, vi } from "vitest";
import { blobToBase64 } from "./blob-base64";

type ReaderHooks = {
  result?: string | ArrayBuffer | null;
  error?: DOMException | null;
  fail?: boolean;
};

function stubFileReader(hooks: ReaderHooks = {}) {
  class FakeFileReader {
    result: string | ArrayBuffer | null = null;
    error: DOMException | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    readAsDataURL() {
      queueMicrotask(() => {
        if (hooks.fail) {
          this.error = hooks.error ?? new DOMException("read failed");
          this.onerror?.();
          return;
        }
        this.result = hooks.result === undefined
          ? "data:application/octet-stream;base64,"
          : hooks.result;
        this.onload?.();
      });
    }
  }

  vi.stubGlobal("FileReader", FakeFileReader);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("blobToBase64", () => {
  it("strips the data-URL prefix and returns the base64 payload", async () => {
    stubFileReader({ result: "data:image/png;base64,YWJjMTIz" });
    await expect(blobToBase64(new Blob([new Uint8Array([1, 2, 3])]))).resolves.toBe("YWJjMTIz");
  });

  it("returns an empty string for an empty blob payload", async () => {
    stubFileReader({ result: "data:application/octet-stream;base64," });
    await expect(blobToBase64(new Blob([]))).resolves.toBe("");
  });

  it("handles binary-looking base64 after the comma", async () => {
    const binaryBase64 = btoa(String.fromCharCode(0, 255, 128, 1));
    stubFileReader({ result: `data:application/octet-stream;base64,${binaryBase64}` });
    await expect(blobToBase64(new Blob([new Uint8Array([0, 255, 128, 1])]))).resolves.toBe(binaryBase64);
  });

  it("returns an empty string when the data URL has no comma", async () => {
    stubFileReader({ result: "not-a-data-url" });
    await expect(blobToBase64(new Blob([new Uint8Array([1])]))).resolves.toBe("");
  });

  it("returns an empty string when FileReader.result is not a string", async () => {
    stubFileReader({ result: new ArrayBuffer(4) });
    await expect(blobToBase64(new Blob([new Uint8Array([1])]))).resolves.toBe("");
  });

  it("rejects when FileReader fails", async () => {
    const error = new DOMException("EncodingError");
    stubFileReader({ fail: true, error });
    await expect(blobToBase64(new Blob([new Uint8Array([1])]))).rejects.toBe(error);
  });
});
