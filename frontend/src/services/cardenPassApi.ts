import { tokenStorage } from "@/lib/api-client";

const PASS_API_BASE_URL = (
  process.env.NEXT_PUBLIC_PASS_API_BASE_URL || "http://localhost:8081"
).replace(/\/+$/, "");

interface PassApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export class CardenPassApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "CardenPassApiError";
    this.status = status;
    this.code = code;
  }
}

export interface PassClientInfo {
  client_id: string;
  name: string;
  pass_type: string;
  required_context: string;
  allowed_redirect_url: string;
  quota_limit: number;
  quota_period: "monthly" | "daily" | "unlimited";
}

export interface PassStatus {
  bound: boolean;
  bound_at: string | null;
  quota_limit: number;
  quota_used: number;
  quota_remaining: number;
  reset_at: string;
}

export interface RequestOTPResponse {
  message: string;
  cooldown_seconds: number;
}

export interface VerifyOTPResponse {
  bound: boolean;
  context_type: string;
  bound_at: string;
}

export interface IssuePassResponse {
  token: string;
  expires_at: string;
  redirect_url: string;
}

async function passRequest<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {}
): Promise<T> {
  const token = tokenStorage.getAccessToken();
  if (!token) {
    throw new CardenPassApiError(
      401,
      "UNAUTHORIZED",
      "Sesi Cardén Anda belum aktif. Silakan masuk kembali."
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${PASS_API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new CardenPassApiError(
      0,
      "NETWORK_ERROR",
      "Layanan Cardén Pass sedang tidak dapat dijangkau. Fitur kartu digital Anda tetap berjalan normal."
    );
  }

  let env: PassApiEnvelope<T> | null = null;
  try {
    env = (await res.json()) as PassApiEnvelope<T>;
  } catch {
    // non-JSON response handled below
  }

  if (!res.ok || !env || !env.success || env.data === undefined) {
    throw new CardenPassApiError(
      res.status,
      env?.error?.code || "PASS_API_ERROR",
      env?.error?.message || "Permintaan ke Cardén Pass gagal diproses."
    );
  }

  return env.data;
}

export const cardenPassApi = {
  getClientInfo(clientId: string): Promise<PassClientInfo> {
    return passRequest<PassClientInfo>(
      `/v1/clients/${encodeURIComponent(clientId)}`
    );
  },

  getStatus(params?: {
    clientId?: string;
    contextType?: string;
    passType?: string;
  }): Promise<PassStatus> {
    const q = new URLSearchParams();
    if (params?.clientId) q.set("client_id", params.clientId);
    if (params?.contextType) q.set("context_type", params.contextType);
    if (params?.passType) q.set("pass_type", params.passType);
    const qs = q.toString();
    return passRequest<PassStatus>(`/v1/passes/status${qs ? `?${qs}` : ""}`);
  },

  requestOTP(contextType: string, email: string): Promise<RequestOTPResponse> {
    return passRequest<RequestOTPResponse>("/v1/anchors/request-otp", {
      method: "POST",
      body: { context_type: contextType, email },
    });
  },

  verifyOTP(
    contextType: string,
    email: string,
    otp: string
  ): Promise<VerifyOTPResponse> {
    return passRequest<VerifyOTPResponse>("/v1/anchors/verify-otp", {
      method: "POST",
      body: { context_type: contextType, email, otp },
    });
  },

  // NOTE: Never persist the returned pass token in localStorage or analytics.
  issuePass(clientId: string): Promise<IssuePassResponse> {
    return passRequest<IssuePassResponse>("/v1/passes/issue", {
      method: "POST",
      body: { client_id: clientId },
    });
  },
};
