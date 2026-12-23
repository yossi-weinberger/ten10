import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  appDataDirMock,
  joinMock,
  existsMock,
  removeMock,
  writeTextFileMock,
  readTextFileMock,
  readFileMock,
  writeFileMock,
  strongholdLoadMock,
} = vi.hoisted(() => ({
  appDataDirMock: vi.fn(),
  joinMock: vi.fn(),
  existsMock: vi.fn(),
  removeMock: vi.fn(),
  writeTextFileMock: vi.fn(),
  readTextFileMock: vi.fn(),
  readFileMock: vi.fn(),
  writeFileMock: vi.fn(),
  strongholdLoadMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/path", () => ({
  appDataDir: appDataDirMock,
  join: joinMock,
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: existsMock,
  remove: removeMock,
  writeTextFile: writeTextFileMock,
  readTextFile: readTextFileMock,
  readFile: readFileMock,
  writeFile: writeFileMock,
}));

vi.mock("@tauri-apps/plugin-stronghold", () => ({
  Stronghold: {
    load: strongholdLoadMock,
  },
}));

import {
  changePassword,
  disableLock,
  generateRecoveryKey,
  isDesktopLockEnabled,
  isUnlocked,
  lockNow,
  removeVaultAndRecoveryKeyOnly,
  resetVaultWithNewPassword,
  setupLock,
  unlock,
  verifyRecoveryKey,
} from "./appLock.service";

const VAULT_PATH = "/app-data/app_vault.hold";
const HASH_PATH = "/app-data/recovery_key_hash.txt";
const APP_DATA_DIR = "/app-data";

type MockStronghold = {
  loadClient: ReturnType<typeof vi.fn>;
  createClient: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  unload: ReturnType<typeof vi.fn>;
  storeInsert: ReturnType<typeof vi.fn>;
};

function createMockStronghold(
  options: { loadClientRejects?: boolean } = {},
): MockStronghold {
  const storeInsert = vi.fn().mockResolvedValue(undefined);
  const client = {
    getStore: () => ({
      insert: storeInsert,
    }),
  };
  const loadClient = vi.fn().mockImplementation(async () => {
    if (options.loadClientRejects) {
      throw new Error("client missing");
    }
    return client;
  });
  const createClient = vi.fn().mockResolvedValue(client);
  const save = vi.fn().mockResolvedValue(undefined);
  const unload = vi.fn().mockResolvedValue(undefined);
  return { loadClient, createClient, save, unload, storeInsert };
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function enableDesktop(): void {
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
}

function disableDesktop(): void {
  vi.stubGlobal("window", {});
}

function stubDeterministicRandom(): void {
  vi.spyOn(crypto, "getRandomValues").mockImplementation(
    ((array: Uint8Array) => {
      array.fill(0);
      return array;
    }) as typeof crypto.getRandomValues,
  );
}

describe("appLock.service", () => {
  beforeEach(() => {
    appDataDirMock.mockReset();
    joinMock.mockReset();
    existsMock.mockReset();
    removeMock.mockReset();
    writeTextFileMock.mockReset();
    readTextFileMock.mockReset();
    readFileMock.mockReset();
    writeFileMock.mockReset();
    strongholdLoadMock.mockReset();

    appDataDirMock.mockResolvedValue(APP_DATA_DIR);
    joinMock.mockImplementation(async (dir: string, file: string) => {
      return `${dir}/${file}`;
    });
    existsMock.mockResolvedValue(false);
    removeMock.mockResolvedValue(undefined);
    writeTextFileMock.mockResolvedValue(undefined);
    readTextFileMock.mockResolvedValue("");
    readFileMock.mockResolvedValue(new Uint8Array([1, 2, 3]));
    writeFileMock.mockResolvedValue(undefined);

    stubDeterministicRandom();
    lockNow();
  });

  afterEach(() => {
    lockNow();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("isDesktopLockEnabled", () => {
    it("returns false when not on desktop", async () => {
      disableDesktop();
      await expect(isDesktopLockEnabled()).resolves.toBe(false);
      expect(existsMock).not.toHaveBeenCalled();
    });

    it("returns true when the vault file exists on desktop", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(true);
      await expect(isDesktopLockEnabled()).resolves.toBe(true);
      expect(existsMock).toHaveBeenCalledWith(VAULT_PATH);
    });

    it("returns false when the vault file is missing on desktop", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(false);
      await expect(isDesktopLockEnabled()).resolves.toBe(false);
    });

    it("returns false when filesystem checks throw", async () => {
      enableDesktop();
      existsMock.mockRejectedValue(new Error("fs unavailable"));
      await expect(isDesktopLockEnabled()).resolves.toBe(false);
    });
  });

  describe("setupLock", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(setupLock("pw")).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("removes leftover vault/hash, creates client store, and unlocks", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(true);
      const stronghold = createMockStronghold({ loadClientRejects: true });
      strongholdLoadMock.mockResolvedValue(stronghold);

      const result = await setupLock("password-1");

      expect(result.recoveryKey).toBe("A".repeat(24));
      expect(removeMock).toHaveBeenCalledWith(VAULT_PATH);
      expect(removeMock).toHaveBeenCalledWith(HASH_PATH);
      expect(strongholdLoadMock).toHaveBeenCalledWith(VAULT_PATH, "password-1");
      expect(stronghold.createClient).toHaveBeenCalledWith("app_lock");
      expect(stronghold.storeInsert).toHaveBeenCalledWith("initialized", [1]);
      expect(stronghold.save).toHaveBeenCalledTimes(1);
      expect(writeTextFileMock).toHaveBeenCalledWith(
        HASH_PATH,
        await sha256Hex(result.recoveryKey),
      );
      expect(isUnlocked()).toBe(true);
    });

    it("reuses an existing stronghold client when loadClient succeeds", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);

      await setupLock("password-1");

      expect(stronghold.loadClient).toHaveBeenCalledWith("app_lock");
      expect(stronghold.createClient).not.toHaveBeenCalled();
    });
  });

  describe("unlock / lockNow / isUnlocked", () => {
    it("unlock throws when not on desktop", async () => {
      disableDesktop();
      await expect(unlock("pw")).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("unlock loads the vault and marks the session unlocked", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);

      await unlock("correct");

      expect(strongholdLoadMock).toHaveBeenCalledWith(VAULT_PATH, "correct");
      expect(stronghold.loadClient).toHaveBeenCalledWith("app_lock");
      expect(isUnlocked()).toBe(true);
    });

    it("unlock propagates Stronghold load failures", async () => {
      enableDesktop();
      strongholdLoadMock.mockRejectedValue(new Error("bad password"));
      await expect(unlock("wrong")).rejects.toThrow("bad password");
      expect(isUnlocked()).toBe(false);
    });

    it("lockNow unloads the in-memory stronghold and clears unlocked", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);
      await unlock("correct");
      expect(isUnlocked()).toBe(true);

      lockNow();

      expect(stronghold.unload).toHaveBeenCalledTimes(1);
      expect(isUnlocked()).toBe(false);
    });

    it("lockNow is safe when there is no stronghold instance", () => {
      expect(isUnlocked()).toBe(false);
      expect(() => lockNow()).not.toThrow();
      expect(isUnlocked()).toBe(false);
    });

    it("lockNow swallows unload rejections", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      stronghold.unload.mockRejectedValue(new Error("unload failed"));
      strongholdLoadMock.mockResolvedValue(stronghold);
      await unlock("correct");

      expect(() => lockNow()).not.toThrow();
      expect(isUnlocked()).toBe(false);
    });
  });

  describe("verifyRecoveryKey", () => {
    it("returns false when not on desktop", async () => {
      disableDesktop();
      await expect(verifyRecoveryKey("key")).resolves.toBe(false);
    });

    it("returns false when the recovery hash file is missing", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(false);
      await expect(verifyRecoveryKey("key")).resolves.toBe(false);
      expect(readTextFileMock).not.toHaveBeenCalled();
    });

    it("returns true when the key matches the stored hash", async () => {
      enableDesktop();
      const key = "recovery-match";
      existsMock.mockResolvedValue(true);
      readTextFileMock.mockResolvedValue(await sha256Hex(key));
      await expect(verifyRecoveryKey(key)).resolves.toBe(true);
    });

    it("trims whitespace around the stored hash before comparing", async () => {
      enableDesktop();
      const key = "recovery-trim";
      existsMock.mockResolvedValue(true);
      readTextFileMock.mockResolvedValue(`  ${await sha256Hex(key)}\n`);
      await expect(verifyRecoveryKey(key)).resolves.toBe(true);
    });

    it("returns false when the key does not match", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(true);
      readTextFileMock.mockResolvedValue(await sha256Hex("stored"));
      await expect(verifyRecoveryKey("other")).resolves.toBe(false);
    });

    it("returns false when reading the hash throws", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(true);
      readTextFileMock.mockRejectedValue(new Error("read failed"));
      await expect(verifyRecoveryKey("key")).resolves.toBe(false);
    });
  });

  describe("generateRecoveryKey", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(generateRecoveryKey()).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("throws when the session is locked", async () => {
      enableDesktop();
      await expect(generateRecoveryKey()).rejects.toThrow(
        "Must be unlocked to generate recovery key",
      );
    });

    it("writes a new recovery hash while unlocked", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);
      await unlock("pw");

      const key = await generateRecoveryKey();

      expect(key).toBe("A".repeat(24));
      expect(writeTextFileMock).toHaveBeenCalledWith(
        HASH_PATH,
        await sha256Hex(key),
      );
    });
  });

  describe("resetVaultWithNewPassword", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(resetVaultWithNewPassword("new")).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("clears any session, removes vault artifacts, and sets up a new lock", async () => {
      enableDesktop();
      const first = createMockStronghold();
      const second = createMockStronghold();
      strongholdLoadMock
        .mockResolvedValueOnce(first)
        .mockResolvedValueOnce(second);
      await unlock("old");
      expect(isUnlocked()).toBe(true);

      existsMock.mockResolvedValue(true);
      const result = await resetVaultWithNewPassword("brand-new");

      expect(first.unload).toHaveBeenCalled();
      expect(removeMock).toHaveBeenCalledWith(VAULT_PATH);
      expect(removeMock).toHaveBeenCalledWith(HASH_PATH);
      expect(result.recoveryKey).toBe("A".repeat(24));
      expect(isUnlocked()).toBe(true);
      expect(strongholdLoadMock).toHaveBeenLastCalledWith(
        VAULT_PATH,
        "brand-new",
      );
    });
  });

  describe("changePassword", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(changePassword("old", "new")).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("throws when the session is locked", async () => {
      enableDesktop();
      await expect(changePassword("old", "new")).rejects.toThrow(
        "Must be unlocked to change password",
      );
    });

    it("throws when the current password is incorrect", async () => {
      enableDesktop();
      const session = createMockStronghold();
      strongholdLoadMock
        .mockResolvedValueOnce(session)
        .mockRejectedValueOnce(new Error("bad key"));
      await unlock("session");

      await expect(changePassword("wrong-old", "new")).rejects.toThrow(
        "Current password is incorrect",
      );
    });

    it("recreates the vault with the new password and restores the recovery hash", async () => {
      enableDesktop();
      const session = createMockStronghold();
      const verifier = createMockStronghold();
      const recreated = createMockStronghold();
      strongholdLoadMock
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(verifier)
        .mockResolvedValueOnce(recreated);

      await unlock("old-password");

      const existingHash = await sha256Hex("kept-recovery");
      const existingVault = new Uint8Array([9, 9, 9]);
      existsMock.mockResolvedValue(true);
      readFileMock.mockResolvedValue(existingVault);
      readTextFileMock.mockResolvedValue(existingHash);

      await changePassword("old-password", "new-password");

      expect(verifier.loadClient).toHaveBeenCalledWith("app_lock");
      expect(verifier.unload).toHaveBeenCalled();
      expect(writeTextFileMock).toHaveBeenCalledWith(HASH_PATH, existingHash);
      expect(isUnlocked()).toBe(true);
    });

    it("rolls back vault/hash and reports success when recreation fails", async () => {
      enableDesktop();
      const session = createMockStronghold();
      const verifier = createMockStronghold();
      const restored = createMockStronghold();
      strongholdLoadMock
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(verifier)
        .mockRejectedValueOnce(new Error("setup boom"))
        .mockResolvedValueOnce(restored);

      await unlock("old-password");

      const existingHash = "abc123";
      const existingVault = new Uint8Array([4, 5, 6]);
      existsMock.mockResolvedValue(true);
      readFileMock.mockResolvedValue(existingVault);
      readTextFileMock.mockResolvedValue(existingHash);

      await expect(changePassword("old-password", "new-password")).rejects.toThrow(
        "Failed to change password: setup boom. Rollback completed successfully.",
      );

      expect(writeFileMock).toHaveBeenCalledWith(VAULT_PATH, existingVault);
      expect(writeTextFileMock).toHaveBeenCalledWith(HASH_PATH, existingHash);
      expect(isUnlocked()).toBe(true);
    });

    it("includes rollback failure details when restore also fails", async () => {
      enableDesktop();
      const session = createMockStronghold();
      const verifier = createMockStronghold();
      strongholdLoadMock
        .mockResolvedValueOnce(session)
        .mockResolvedValueOnce(verifier)
        .mockRejectedValueOnce(new Error("setup boom"));

      await unlock("old-password");

      existsMock.mockResolvedValue(true);
      readFileMock.mockResolvedValue(new Uint8Array([1]));
      readTextFileMock.mockResolvedValue("hash");
      writeFileMock.mockRejectedValue(new Error("disk full"));

      await expect(changePassword("old-password", "new-password")).rejects.toThrow(
        "Failed to change password: setup boom. Rollback failed: disk full",
      );
    });
  });

  describe("disableLock", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(disableLock()).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("throws when the session is locked", async () => {
      enableDesktop();
      await expect(disableLock()).rejects.toThrow(
        "Must be unlocked to disable lock",
      );
    });

    it("unloads the session and removes vault plus recovery hash", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);
      await unlock("pw");
      existsMock.mockResolvedValue(true);

      await disableLock();

      expect(stronghold.unload).toHaveBeenCalled();
      expect(removeMock).toHaveBeenCalledWith(VAULT_PATH);
      expect(removeMock).toHaveBeenCalledWith(HASH_PATH);
      expect(isUnlocked()).toBe(false);
    });
  });

  describe("removeVaultAndRecoveryKeyOnly", () => {
    it("throws when not on desktop", async () => {
      disableDesktop();
      await expect(removeVaultAndRecoveryKeyOnly()).rejects.toThrow(
        "App lock is only available on desktop",
      );
    });

    it("removes vault artifacts without requiring an unlocked session", async () => {
      enableDesktop();
      existsMock.mockResolvedValue(true);
      expect(isUnlocked()).toBe(false);

      await removeVaultAndRecoveryKeyOnly();

      expect(removeMock).toHaveBeenCalledWith(VAULT_PATH);
      expect(removeMock).toHaveBeenCalledWith(HASH_PATH);
      expect(isUnlocked()).toBe(false);
    });

    it("clears an existing unlocked session before deleting files", async () => {
      enableDesktop();
      const stronghold = createMockStronghold();
      strongholdLoadMock.mockResolvedValue(stronghold);
      await unlock("pw");
      existsMock.mockResolvedValue(true);

      await removeVaultAndRecoveryKeyOnly();

      expect(stronghold.unload).toHaveBeenCalled();
      expect(isUnlocked()).toBe(false);
    });
  });
});
