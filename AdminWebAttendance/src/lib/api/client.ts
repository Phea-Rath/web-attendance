import { auth, FUNCTIONS_BASE_URL } from "@/lib/firebase/config";

export class ApiRejectedError extends Error {
  statusCode: number;
  messageKm?: string;

  constructor(statusCode: number, message: string, messageKm?: string) {
    super(message);
    this.name = "ApiRejectedError";
    this.statusCode = statusCode;
    this.messageKm = messageKm;
  }

  static fromBody(statusCode: number, rawBody: string, lang: "en" | "km" = "en"): ApiRejectedError {
    let msg = rawBody || `Request rejected (${statusCode})`;
    let msgKm: string | undefined;
    try {
      const parsed = JSON.parse(rawBody) as Record<string, unknown>;
      msgKm = typeof parsed.message_km === "string" ? parsed.message_km : undefined;
      const preferred =
        (lang === "km" ? parsed.message_km : parsed.error) ??
        parsed.error ??
        parsed.message;
      if (typeof preferred === "string" && preferred.trim()) {
        msg = preferred;
      }
    } catch {
      // non-JSON response
    }
    return new ApiRejectedError(statusCode, msg, msgKm);
  }
}

export async function getAuthHeaders(includeAuth = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (includeAuth && auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  return headers;
}

export interface CallFunctionOptions {
  method?: "GET" | "POST";
  body?: unknown;
  query?: Record<string, string | undefined>;
  includeAuth?: boolean;
  timeoutMs?: number;
  lang?: "en" | "km";
}

export async function callFunction<T = Record<string, unknown>>(
  name: string,
  options: CallFunctionOptions = {},
): Promise<T> {
  const {
    method = "POST",
    body,
    query,
    includeAuth = true,
    timeoutMs = 25000,
    lang = "en",
  } = options;

  const url = new URL(`${FUNCTIONS_BASE_URL}/${name}`);
  if (query) {
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined && val !== "") {
        url.searchParams.set(key, val);
      }
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = await getAuthHeaders(includeAuth);
    const res = await fetch(url.toString(), {
      method,
      headers,
      body: method === "POST" && body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    if (res.status >= 400 && res.status < 500) {
      throw ApiRejectedError.fromBody(res.status, text, lang);
    }
    if (!res.ok) {
      let msg = `Server error (${res.status})`;
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        const errText = (lang === "km" ? parsed.message_km : parsed.error) ?? parsed.message;
        if (typeof errText === "string" && errText) msg = errText;
      } catch {
        // raw body
      }
      throw new Error(msg);
    }

    if (!text) return {} as T;
    return JSON.parse(text) as T;
  } finally {
    clearTimeout(timer);
  }
}
