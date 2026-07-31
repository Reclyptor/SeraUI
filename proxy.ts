import { auth } from "@/lib/auth";
import { isUsableSession } from "@/lib/session";
import { NextResponse } from "next/server";

const SERA_API_URL = process.env.SERA_API_URL ?? "http://localhost:3001";

// Use auth() as a wrapper — NOT a bare function call.
// The wrapper pattern ensures NextAuth writes the updated session cookie
// onto the response when the JWT callback refreshes tokens. Without this,
// a refreshed token stays in server memory but the browser keeps the old
// cookie, causing `invalid_grant` on the next request.
export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;

  // Presence of a session is not enough — a session whose refresh failed keeps
  // a valid cookie but no access token. Letting it through means SSR renders,
  // calls SERA, gets a 401 back, and throws an unhandled error instead of
  // sending the user to sign in.
  const authenticated = isUsableSession(req.auth);

  if (pathname.startsWith("/api/v1/agent")) {
    if (!authenticated) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.rewrite(new URL(`${SERA_API_URL}${pathname}${search}`));
  }

  if (!authenticated) {
    const signinURL = new URL("/api/auth/signin", req.url);
    signinURL.searchParams.set("callbackUrl", req.url);
    return NextResponse.redirect(signinURL);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/api/v1/agent/:path*",
    "/((?!api/auth|_next/static|_next/image|favicon.ico|health).*)",
  ],
};
