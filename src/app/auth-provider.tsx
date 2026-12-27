"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiClient } from "@/lib/api";
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  setUnauthorizedHandler,
} from "@/lib/auth/session";
import { useRouter } from "next/navigation";

export type AuthRole =
  | "ADMIN"
  | "LAB_MEMBER"
  | "WAITING_ASSIGNMENT"
  | "INTERN";
type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

type AuthContextValue = {
  role: AuthRole | null;
  status: AuthStatus;
  error: string;
  signIn: (email: string, password: string) => Promise<AuthRole>;
  signInWithGoogle: (code: string) => Promise<AuthRole>;
  signOut: () => void;
  reloadProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function getRole(profile: unknown): AuthRole {
  if (typeof profile !== "object" || profile === null) {
    throw new Error("The API profile did not include a recognized role.");
  }

  const root = profile as Record<string, unknown>;
  const nestedUser =
    typeof root.user === "object" && root.user !== null
      ? (root.user as Record<string, unknown>)
      : null;
  const candidates = [
    root.role,
    root.roles,
    nestedUser?.role,
    nestedUser?.roles,
  ];
  for (const candidate of candidates) {
    const roles = Array.isArray(candidate) ? candidate : [candidate];
    const role = roles.find(
      (value): value is AuthRole =>
        value === "ADMIN" ||
        value === "LAB_MEMBER" ||
        value === "WAITING_ASSIGNMENT" ||
        value === "INTERN",
    );
    if (role) return role;
  }

  throw new Error("The API profile did not include a recognized role.");
}

function readAccessToken(loginResponse: unknown) {
  if (typeof loginResponse !== "object" || loginResponse === null) {
    throw new Error("The login response did not include an access token.");
  }
  const response = loginResponse as Record<string, unknown>;
  const token = response.access_token ?? response.accessToken;
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("The login response did not include an access token.");
  }
  return token;
}

function getMessage(error: unknown) {
  return error instanceof Error ? error.message : "Authentication failed.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [role, setRole] = useState<AuthRole | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [error, setError] = useState("");

  const reloadProfile = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const profile = await apiClient.auth.profile();
      setRole(getRole(profile));
      setStatus("authenticated");
    } catch (profileError) {
      if (profileError instanceof ApiError && profileError.status === 401) {
        clearAccessToken();
        setRole(null);
        setStatus("unauthenticated");
        return;
      }
      setRole(null);
      setStatus("error");
      setError(getMessage(profileError));
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((returnTo) => {
      setRole(null);
      setStatus("unauthenticated");
      setError("");
      router.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    });
    return () => setUnauthorizedHandler(null);
  }, [router]);

  useEffect(() => {
    if (!getAccessToken()) {
      const timeoutId = window.setTimeout(
        () => setStatus("unauthenticated"),
        0,
      );
      return () => window.clearTimeout(timeoutId);
    }
    const controller = new AbortController();
    apiClient.auth
      .profile(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        setRole(getRole(profile));
        setStatus("authenticated");
      })
      .catch((profileError: unknown) => {
        if (controller.signal.aborted) return;
        if (profileError instanceof ApiError && profileError.status === 401) {
          clearAccessToken();
          setRole(null);
          setStatus("unauthenticated");
          return;
        }
        setRole(null);
        setStatus("error");
        setError(getMessage(profileError));
      });
    return () => controller.abort();
  }, []);

  const authenticateWithToken = useCallback(async (token: string) => {
    setAccessToken(token);
    try {
      const profile = await apiClient.auth.profile();
      const authenticatedRole = getRole(profile);
      setRole(authenticatedRole);
      setStatus("authenticated");
      setError("");
      return authenticatedRole;
    } catch (profileError) {
      clearAccessToken();
      setRole(null);
      setStatus("unauthenticated");
      throw profileError;
    }
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const response = await apiClient.auth.login({ email, password });
      return authenticateWithToken(readAccessToken(response));
    },
    [authenticateWithToken],
  );

  const signInWithGoogle = useCallback(
    async (code: string) => {
      const response = await apiClient.auth.exchangeGoogleCode({ code });
      return authenticateWithToken(readAccessToken(response));
    },
    [authenticateWithToken],
  );

  const signOut = useCallback(() => {
    clearAccessToken();
    setRole(null);
    setStatus("unauthenticated");
    setError("");
  }, []);

  const value = useMemo(
    () => ({
      role,
      status,
      error,
      signIn,
      signInWithGoogle,
      signOut,
      reloadProfile,
    }),
    [role, status, error, signIn, signInWithGoogle, signOut, reloadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
