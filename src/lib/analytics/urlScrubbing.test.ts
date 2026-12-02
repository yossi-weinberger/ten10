import { describe, it, expect } from "vitest";
import { scrubSensitiveUrl } from "./urlScrubbing";

describe("scrubSensitiveUrl", () => {
  it("redacts access and refresh tokens from a Supabase OAuth callback fragment", () => {
    const url =
      "https://ten10-app.com/#access_token=eyJhbGciOi.SECRET.abc&expires_at=1753900000&expires_in=3600&refresh_token=r3fr3sh-secret&token_type=bearer";
    const scrubbed = scrubSensitiveUrl(url);

    expect(scrubbed).not.toContain("eyJhbGciOi.SECRET.abc");
    expect(scrubbed).not.toContain("r3fr3sh-secret");
    expect(scrubbed).toContain("access_token=[REDACTED]");
    expect(scrubbed).toContain("refresh_token=[REDACTED]");
    // Non-sensitive fragment params are preserved.
    expect(scrubbed).toContain("expires_at=1753900000");
    expect(scrubbed).toContain("token_type=bearer");
  });

  it("redacts provider tokens carried alongside the session", () => {
    const url =
      "https://ten10-app.com/#provider_token=ya29.google-secret&provider_refresh_token=1//refresh-secret&access_token=a";
    const scrubbed = scrubSensitiveUrl(url);

    expect(scrubbed).not.toContain("ya29.google-secret");
    expect(scrubbed).not.toContain("1//refresh-secret");
    expect(scrubbed).toContain("provider_token=[REDACTED]");
    expect(scrubbed).toContain("provider_refresh_token=[REDACTED]");
  });

  it("redacts sensitive params in the query string (PKCE code, magic-link token)", () => {
    expect(scrubSensitiveUrl("https://ten10-app.com/reset-password?code=one-time-code")).toBe(
      "https://ten10-app.com/reset-password?code=[REDACTED]"
    );
    expect(scrubSensitiveUrl("https://ten10-app.com/?token=magiclink&email=a@b.com")).toBe(
      "https://ten10-app.com/?token=[REDACTED]&email=[REDACTED]"
    );
  });

  it("leaves URLs without sensitive parameters untouched", () => {
    const url = "https://ten10-app.com/dashboard?tab=transactions&sort=date#section-2";
    expect(scrubSensitiveUrl(url)).toBe(url);
  });

  it("matches parameter names case-insensitively", () => {
    expect(scrubSensitiveUrl("https://ten10-app.com/#Access_Token=x")).toBe(
      "https://ten10-app.com/#Access_Token=[REDACTED]"
    );
  });

  it("does not partial-match a longer, unrelated parameter name", () => {
    const url = "https://ten10-app.com/?my_code_ref=keepme";
    expect(scrubSensitiveUrl(url)).toBe(url);
  });

  it("drops the query and hash from Takbull support return URLs", () => {
    const returned =
      "https://ten10-app.com/support/thanks?order_reference=613&uniqId=6e1a&token=SECRET&Last4Digits=0000&TokenExpirationMonth=04#paid";
    expect(scrubSensitiveUrl(returned)).toBe("https://ten10-app.com/support/thanks");
    expect(scrubSensitiveUrl("https://ten10-app.com/support/failed?statusDescription=declined")).toBe(
      "https://ten10-app.com/support/failed"
    );
    expect(scrubSensitiveUrl("/support/thanks?Last4Digits=0000")).toBe("/support/thanks");
  });

  it("drops the query and hash from SUMIT support return URLs", () => {
    const returned =
      "https://ten10-app.com/support/thanks?OG-CustomerID=1234567&OG-PaymentID=987654321&OG-ExternalIdentifier=abc&OG-DocumentNumber=40001";
    expect(scrubSensitiveUrl(returned)).toBe("https://ten10-app.com/support/thanks");
    expect(scrubSensitiveUrl("https://ten10-app.com/support/thanks/?OG-PaymentID=1")).toBe(
      "https://ten10-app.com/support/thanks"
    );
    expect(scrubSensitiveUrl("/support/thanks?OG-PaymentID=987654321")).toBe("/support/thanks");
  });

  it("redacts SUMIT OG-* params on any other URL", () => {
    expect(
      scrubSensitiveUrl("https://ten10-app.com/about?OG-PaymentID=987654321&tab=info&og-customerid=55")
    ).toBe("https://ten10-app.com/about?OG-PaymentID=[REDACTED]&tab=info&og-customerid=[REDACTED]");
    const url = "https://ten10-app.com/?blog-id=7";
    expect(scrubSensitiveUrl(url)).toBe(url);
  });

  it("returns an empty string for nullish or non-string input", () => {
    expect(scrubSensitiveUrl(null)).toBe("");
    expect(scrubSensitiveUrl(undefined)).toBe("");
    expect(scrubSensitiveUrl("")).toBe("");
  });

  it("redacts OAuth callback error, error_code and error_description in the query", () => {
    const url =
      "https://ten10-app.com/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&utm_source=whatsapp";
    const scrubbed = scrubSensitiveUrl(url);

    expect(scrubbed).toBe(
      "https://ten10-app.com/?error=[REDACTED]&error_code=[REDACTED]&error_description=[REDACTED]&utm_source=whatsapp"
    );
    expect(scrubbed).not.toContain("access_denied");
    expect(scrubbed).not.toContain("otp_expired");
    expect(scrubbed).not.toContain("Email+link");
  });

  it("redacts the same OAuth error params in the fragment", () => {
    const url =
      "https://ten10-app.com/#error=server_error&error_description=Unable+to+exchange+external+code&error_code=unexpected_failure";
    const scrubbed = scrubSensitiveUrl(url);

    expect(scrubbed).toBe(
      "https://ten10-app.com/#error=[REDACTED]&error_description=[REDACTED]&error_code=[REDACTED]"
    );
    expect(scrubbed).not.toContain("server_error");
    expect(scrubbed).not.toContain("Unable+to+exchange");
    expect(scrubbed).not.toContain("unexpected_failure");
  });

  it("does not partial-match error inside a longer, unrelated parameter name", () => {
    const url = "https://ten10-app.com/?error_ref=keepme&fatal_error=keepme";
    expect(scrubSensitiveUrl(url)).toBe(url);
  });
});
