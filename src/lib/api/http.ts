import {
  getAccessToken,
  handleUnauthorizedSession,
} from "../auth/session";

export interface HttpClientConfig {
  baseUrl: string;
  getToken?: () => string | null;
}

export interface RequestOptions extends RequestInit {
  idempotencyKey?: string;
}

export type ApiRequest = <T>(
  path: string,
  options?: RequestOptions,
) => Promise<T>;

export class ApiError extends Error {
  public readonly status: number;
  public readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }

  get isValidationError(): boolean {
    return this.status === 400;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }
}

export function createHttpClient(config: HttpClientConfig) {
  const normalizedBaseUrl = config.baseUrl.replace(/\/+$/, "");

  return async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const { idempotencyKey, headers: customHeaders, ...rest } = options;
    const headers = new Headers(customHeaders);

    if (!headers.has("Content-Type") && rest.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    const token = config.getToken?.() ?? getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    if (idempotencyKey) {
      headers.set("Idempotency-Key", idempotencyKey);
    }

    const response = await fetch(`${normalizedBaseUrl}${path}`, {
      ...rest,
      headers,
    });
    const data = await readResponseBody(response);

    if (!response.ok) {
      if (
        response.status === 401 &&
        path !== "/auth/login" &&
        path !== "/auth/google/exchange"
      ) {
        handleUnauthorizedSession();
      }
      throw new ApiError(
        response.status,
        data,
        response.status === 403
          ? "Access denied. You do not have permission to perform this action."
          : getServerMessage(data) ??
              `API request failed with status ${response.status}`,
      );
    }

    return data as T;
  };
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;

  const contentType = response.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return text;

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (!response.ok) return text;

    throw new SyntaxError(
      `The API returned invalid JSON for a successful response: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function getServerMessage(data: unknown): string | undefined {
  if (
    typeof data !== "object" ||
    data === null ||
    !("message" in data)
  ) {
    return undefined;
  }

  const { message } = data;
  if (Array.isArray(message)) {
    return message.map(String).join(", ");
  }
  if (message === undefined || message === null) return undefined;
  return String(message);
}
