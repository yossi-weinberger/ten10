import { describe, expect, it } from "vitest";
import {
  MIN_PASSWORD_LENGTH,
  changePasswordSchema,
  passwordPairSchema,
  passwordSchema,
  validateChangePassword,
  validatePasswordPair,
} from "./appLockPasswordSchema";

describe("MIN_PASSWORD_LENGTH", () => {
  it("is 1", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(1);
  });
});

describe("passwordSchema", () => {
  it("accepts a single character", () => {
    expect(passwordSchema.safeParse("a").success).toBe(true);
  });

  it("accepts whitespace-only input of length >= min", () => {
    expect(passwordSchema.safeParse(" ").success).toBe(true);
  });

  it("rejects an empty string", () => {
    const result = passwordSchema.safeParse("");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.code).toBe("too_small");
      expect(result.error.issues[0]).toMatchObject({
        minimum: MIN_PASSWORD_LENGTH,
      });
    }
  });
});

describe("passwordPairSchema", () => {
  it("accepts matching non-empty passwords", () => {
    expect(
      passwordPairSchema.safeParse({
        password: "secret",
        confirmPassword: "secret",
      }).success,
    ).toBe(true);
  });

  it("rejects when passwords differ", () => {
    const result = passwordPairSchema.safeParse({
      password: "secret",
      confirmPassword: "other",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["confirmPassword"],
            message: "password_mismatch",
          }),
        ]),
      );
    }
  });

  it("rejects empty password fields before mismatch refine", () => {
    const result = passwordPairSchema.safeParse({
      password: "",
      confirmPassword: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.code === "too_small"),
      ).toBe(true);
    }
  });
});

describe("changePasswordSchema", () => {
  it("accepts matching new passwords with a non-empty old password", () => {
    expect(
      changePasswordSchema.safeParse({
        oldPassword: "old",
        newPassword: "new1",
        confirmNewPassword: "new1",
      }).success,
    ).toBe(true);
  });

  it("rejects when new passwords differ", () => {
    const result = changePasswordSchema.safeParse({
      oldPassword: "old",
      newPassword: "new1",
      confirmNewPassword: "new2",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["confirmNewPassword"],
            message: "password_mismatch",
          }),
        ]),
      );
    }
  });

  it("rejects an empty old password", () => {
    const result = changePasswordSchema.safeParse({
      oldPassword: "",
      newPassword: "new1",
      confirmNewPassword: "new1",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some(
          (issue) =>
            issue.code === "too_small" &&
            issue.path.includes("oldPassword"),
        ),
      ).toBe(true);
    }
  });
});

describe("validatePasswordPair", () => {
  it("returns success for matching non-empty passwords", () => {
    expect(
      validatePasswordPair({ password: "ok", confirmPassword: "ok" }),
    ).toEqual({ success: true });
  });

  it("returns too_short when password is empty", () => {
    expect(
      validatePasswordPair({ password: "", confirmPassword: "x" }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns too_short when confirmPassword is empty", () => {
    expect(
      validatePasswordPair({ password: "x", confirmPassword: "" }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns too_short when both are empty (prefer too_short over mismatch)", () => {
    expect(
      validatePasswordPair({ password: "", confirmPassword: "" }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns mismatch when non-empty passwords differ", () => {
    expect(
      validatePasswordPair({ password: "alpha", confirmPassword: "beta" }),
    ).toEqual({ success: false, error: "mismatch" });
  });

  it("treats matching whitespace-only passwords as success", () => {
    expect(
      validatePasswordPair({ password: "  ", confirmPassword: "  " }),
    ).toEqual({ success: true });
  });
});

describe("validateChangePassword", () => {
  it("returns success for a valid change payload", () => {
    expect(
      validateChangePassword({
        oldPassword: "old",
        newPassword: "new",
        confirmNewPassword: "new",
      }),
    ).toEqual({ success: true });
  });

  it("returns too_short when oldPassword is empty", () => {
    expect(
      validateChangePassword({
        oldPassword: "",
        newPassword: "new",
        confirmNewPassword: "new",
      }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns too_short when newPassword is empty", () => {
    expect(
      validateChangePassword({
        oldPassword: "old",
        newPassword: "",
        confirmNewPassword: "x",
      }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns too_short when confirmNewPassword is empty", () => {
    expect(
      validateChangePassword({
        oldPassword: "old",
        newPassword: "new",
        confirmNewPassword: "",
      }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns too_short when both length and mismatch fail", () => {
    expect(
      validateChangePassword({
        oldPassword: "",
        newPassword: "a",
        confirmNewPassword: "b",
      }),
    ).toEqual({ success: false, error: "too_short" });
  });

  it("returns mismatch when new passwords differ and all fields are non-empty", () => {
    expect(
      validateChangePassword({
        oldPassword: "old",
        newPassword: "new1",
        confirmNewPassword: "new2",
      }),
    ).toEqual({ success: false, error: "mismatch" });
  });
});
