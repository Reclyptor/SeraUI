import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { isUsableSession } from "@/lib/session";
import { SERA_API_PREFIX, getSeraApiUrl } from "@/app/config/sera";
import {
  buildSearchParams,
  parseErrorMessage,
  type QueryValue,
} from "./_helpers";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthorizedError";
  }
}

async function authHeaders(): Promise<Record<string, string>> {
  // auth() verifies a real NextAuth session — replaces the old "any cookie
  // present means authenticated" gate that let unrelated cookies (theme,
  // csrf) pass through unauthenticated. A session whose refresh failed is
  // rejected here too: it still decrypts, but carries no access token, so
  // forwarding it would only earn a 401 from SERA.
  const session = await auth();
  if (!isUsableSession(session)) {
    throw new UnauthorizedError();
  }
  const cookieStore = await cookies();
  const all = cookieStore.getAll();
  return {
    Cookie: all.map((c) => `${c.name}=${c.value}`).join("; "),
  };
}

export interface SeraFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  errorContext: string;
  signal?: AbortSignal;
}

export async function seraFetch<T>(
  path: string,
  options: SeraFetchOptions,
): Promise<T> {
  const headers = await authHeaders();
  const query = options.query ? buildSearchParams(options.query) : "";
  const url = `${getSeraApiUrl()}${SERA_API_PREFIX}${path}${query}`;
  const method = options.method ?? "GET";

  const init: RequestInit = {
    method,
    headers,
    signal: options.signal,
  };

  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      init.body = options.body;
    } else {
      init.body = JSON.stringify(options.body);
      (init.headers as Record<string, string>)["Content-Type"] =
        "application/json";
    }
  }

  if (method === "GET") {
    init.cache = "no-store";
  }

  const response = await fetch(url, init);

  if (!response.ok) {
    // Keep auth failures typed. Collapsing a 401 into a generic Error loses the
    // one distinction callers need — "sign in again" versus "the backend broke"
    // — and surfaces as an opaque server-side exception page.
    if (response.status === 401) {
      throw new UnauthorizedError();
    }
    const text = await response.text().catch(() => "");
    throw new Error(
      parseErrorMessage(response.statusText, text, options.errorContext),
    );
  }

  if (response.status === 204 || method === "DELETE") {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}
