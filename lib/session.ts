import type { Session } from "next-auth";

export const REFRESH_ERROR = "RefreshError";

/**
 * A session is usable only if it exists *and* still carries a working access
 * token.
 *
 * When a token refresh fails, the JWT callback clears `accessToken` but still
 * returns a valid token, so the encrypted session cookie stays intact. The
 * session callback flags that state with `error = "RefreshError"`. The result
 * is a session that is authenticated in name only: `auth()` and `req.auth` are
 * both truthy, but any request forwarded to SERA carries no access token and
 * comes back 401.
 *
 * Every server-side gate must treat that state as unauthenticated. Testing for
 * mere presence (`!session`) lets it through.
 */
export function isUsableSession(
  session: Session | null | undefined,
): session is Session {
  return !!session && session.error !== REFRESH_ERROR;
}
