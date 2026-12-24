"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type AuthRole } from "../auth-provider";

function getDestination(role: AuthRole) {
  const returnTo = new URLSearchParams(window.location.search).get("returnTo");
  if (!returnTo || !returnTo.startsWith("/") || returnTo.startsWith("//")) {
    return "/catalog";
  }

  const pathname = new URL(returnTo, window.location.origin).pathname;
  const adminRoute =
    pathname === "/requests" ||
    pathname.startsWith("/requests/") ||
    pathname === "/inventory" ||
    pathname.startsWith("/inventory/") ||
    pathname === "/acquisitions" ||
    pathname.startsWith("/acquisitions/");
  const memberRoute =
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname === "/my-requests" ||
    pathname.startsWith("/my-requests/");

  return role === "ADMIN" && (adminRoute || memberRoute)
    ? returnTo
    : role === "LAB_MEMBER" && memberRoute
      ? returnTo
      : "/catalog";
}

export default function LoginPage() {
  const router = useRouter();
  const { role, status, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && role) {
      router.replace(getDestination(role));
    }
  }, [role, router, status]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const authenticatedRole = await signIn(email.trim(), password);
      router.replace(getDestination(authenticatedRole));
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Sign in failed. Check your credentials and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="login-page">
      <div className="login-card">
        <p className="eyebrow">Polaris Lab Inventory</p>
        <h1>Sign in</h1>
        <p>Use your lab account to continue.</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label className="acquisition-field">
            Email
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="acquisition-field">
            Password
            <input
              required
              minLength={8}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="button primary"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </section>
  );
}
