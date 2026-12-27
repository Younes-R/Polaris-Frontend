"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { API_BASE_URL } from "@/lib/api";
import { useAuth, type AuthRole } from "../auth-provider";
import LoginErrorBanner from "./login-error-banner";
import { LanguageToggle } from "@/components/LanguageToggle";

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
    : (role === "LAB_MEMBER" || role === "INTERN") && memberRoute
      ? returnTo
      : "/catalog";
}

export default function LoginPage() {
  const router = useRouter();
  const t = useTranslations("auth");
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
        loginError instanceof Error ? loginError.message : t("loginFallback"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="login-page">
      <LanguageToggle />
      <div className="login-card">
        <p className="eyebrow">{t("loginEyebrow")}</p>
        <h1>{t("loginTitle")}</h1>
        <p>{t("loginDescription")}</p>
        <Suspense fallback={null}>
          <LoginErrorBanner />
        </Suspense>
        <form
          className="login-form"
          onSubmit={handleSubmit}
        >
          <label className="acquisition-field">
            {t("email")}
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="acquisition-field">
            {t("password")}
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
            <p
              className="form-error"
              role="alert"
            >
              {error}
            </p>
          )}
          <button
            className="button primary"
            type="submit"
            disabled={submitting}
          >
            {submitting ? t("signingIn") : t("signIn")}
          </button>
        </form>
        <a
          href={`${API_BASE_URL}/auth/google`}
          className="button secondary google-sign-in"
        >
          {t("googleSignIn")}
        </a>
        <p className="auth-account-link">
          {t("noAccountYet")}{" "}
          <Link href="/register">{t("createAccountLink")}</Link>
        </p>
      </div>
    </section>
  );
}
