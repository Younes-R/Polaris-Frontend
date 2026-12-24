import type { ApiRequest } from "./http";

export type LoginDto = {
  email: string;
  password: string;
};

export function createAuthClient(request: ApiRequest) {
  return {
    login(body: LoginDto) {
      return request<unknown>("/auth/login", {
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
