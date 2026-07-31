import { describe, it, expect } from "vitest";
import type { Session } from "next-auth";
import { isUsableSession, REFRESH_ERROR } from "./session";

const session = (overrides: Partial<Session> = {}): Session =>
  ({
    user: { id: "user-1" },
    expires: "2099-01-01T00:00:00.000Z",
    ...overrides,
  }) as Session;

describe("isUsableSession", () => {
  it("accepts a healthy session", () => {
    expect(isUsableSession(session())).toBe(true);
  });

  it("rejects null", () => {
    expect(isUsableSession(null)).toBe(false);
  });

  it("rejects undefined", () => {
    expect(isUsableSession(undefined)).toBe(false);
  });

  // The regression this module exists to prevent: refresh failed, the cookie
  // still decrypts, but there is no access token behind it.
  it("rejects a session flagged with RefreshError", () => {
    expect(isUsableSession(session({ error: REFRESH_ERROR }))).toBe(false);
  });

  it("accepts a session carrying an unrelated error", () => {
    expect(isUsableSession(session({ error: "SomethingElse" }))).toBe(true);
  });
});
