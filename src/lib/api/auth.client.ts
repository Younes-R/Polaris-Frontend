import type { ApiRequest } from "./http";

export type LoginDto = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phoneNumber: number;
};

export type GoogleExchangeDto = {
  code: string;
};

export type GoogleExchangeResponse = {
  access_token: string;
};

export function createAuthClient(request: ApiRequest) {
  return {
    login(body: LoginDto) {
      return request<unknown>("/auth/login", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },

    register(payload: RegisterPayload) {
      return request<unknown>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    exchangeGoogleCode(body: GoogleExchangeDto) {
      return request<GoogleExchangeResponse>("/auth/google/exchange", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },

    profile(signal?: AbortSignal) {
      return request<unknown>("/auth/profile", {
        method: "GET",
        signal,
      });
    },
  };
}

export type AuthClient = ReturnType<typeof createAuthClient>;
