import type { ApiEnvelope, AuthResponse } from "@/types/api";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"
).replace(/\/+$/, "");

const ACCESS_TOKEN_KEY = "carden_access_token";
const REFRESH_TOKEN_KEY = "carden_refresh_token";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken(): string | null {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setTokens(accessToken: string, refreshToken: string) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

// Deduplicate concurrent refresh attempts when multiple requests hit 401 simultaneously.
let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = tokenStorage.getRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        tokenStorage.clear();
        return null;
      }
      const env = (await res.json()) as ApiEnvelope<AuthResponse>;
      if (!env.success || !env.data?.access_token || !env.data?.refresh_token) {
        tokenStorage.clear();
        return null;
      }
      tokenStorage.setTokens(env.data.access_token, env.data.refresh_token);
      return env.data.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  auth?: boolean;
  headers?: Record<string, string>;
  cache?: RequestCache;
  next?: NextFetchRequestConfig;
}

export async function apiRequest<T, M = unknown>(
  path: string,
  options: RequestOptions = {}
): Promise<{ data: T; meta?: M }> {
  const {
    method = "GET",
    body,
    formData,
    auth = false,
    headers = {},
    cache,
    next,
  } = options;

  const buildHeaders = (token: string | null): HeadersInit => {
    const h: Record<string, string> = { ...headers };
    if (body !== undefined && !formData) {
      h["Content-Type"] = "application/json";
    }
    if (auth && token) {
      h["Authorization"] = `Bearer ${token}`;
    }
    return h;
  };

  const execute = (token: string | null) =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: buildHeaders(token),
      body: formData ? formData : body !== undefined ? JSON.stringify(body) : undefined,
      cache,
      next,
    });

  let token = auth ? tokenStorage.getAccessToken() : null;
  let res = await execute(token);

  // Automatic single retry after rotating refresh token on 401
  if (res.status === 401 && auth && typeof window !== "undefined") {
    const newToken = await refreshAccessToken();
    if (newToken) {
      token = newToken;
      res = await execute(token);
    }
  }

  if (res.status === 204) {
    return { data: undefined as T };
  }

  let parsed: ApiEnvelope<T, M> | null = null;
  try {
    parsed = (await res.json()) as ApiEnvelope<T, M>;
  } catch {
    if (!res.ok) {
      throw new ApiError(res.status, "HTTP_ERROR", `Request failed with status ${res.status}`);
    }
    throw new ApiError(res.status, "INVALID_RESPONSE", "Expected JSON response from server");
  }

  if (!res.ok || !parsed.success) {
    throw new ApiError(
      res.status,
      parsed.error?.code || "API_ERROR",
      parsed.error?.message || `Request failed with status ${res.status}`,
      parsed.error?.details
    );
  }

  return { data: parsed.data as T, meta: parsed.meta };
}

export function getPublicVCardURL(slug: string): string {
  return `${API_BASE_URL}/api/v1/public/cards/${encodeURIComponent(slug)}/vcard`;
}
