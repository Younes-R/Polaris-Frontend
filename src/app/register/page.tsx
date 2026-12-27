"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { ApiError, apiClient, API_BASE_URL } from "@/lib/api";
import { LanguageToggle } from "@/components/LanguageToggle";

const MIN_PASSWORD_LENGTH = 8;

export default function RegisterPage() {
  const t = useTranslations("auth");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [registered, setRegistered] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");

    if (password !== confirmPassword) {
      setError(t("passwordMismatchError"));
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.auth.register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        phoneNumber: Number(phoneNumber),
      });
      setRegistered(true);
    } catch (registrationError) {
      setError(
        registrationError instanceof ApiError &&
          registrationError.status === 409
          ? t("emailAlreadyInUseError")
          : t("registerGenericError"),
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
        {registered ? (
          <>
            <h1>{t("registerSuccessTitle")}</h1>
            <p className="auth-notice" role="status" aria-live="polite">
              {t("registerSuccessMessage")}
            </p>
            <Link className="button primary" href="/login">
              {t("signInLink")}
            </Link>
          </>
        ) : (
          <>
            <h1>{t("registerTitle")}</h1>
            <p>{t("registerSubtitle")}</p>
            <form className="login-form" onSubmit={handleSubmit}>
              <label className="acquisition-field">
                {t("firstNameLabel")}
                <input
                  required
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              </label>
              <label className="acquisition-field">
                {t("lastNameLabel")}
                <input
                  required
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                />
              </label>
              <label className="acquisition-field">
                {t("emailLabel")}
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="acquisition-field">
                {t("phoneNumberLabel")}
                <input
                  required
                  type="number"
                  step="1"
                  autoComplete="tel"
                  value={phoneNumber}
                  onChange={(event) => setPhoneNumber(event.target.value)}
                />
              </label>
              <label className="acquisition-field">
                {t("passwordLabel")}
                <input
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label className="acquisition-field">
                {t("confirmPasswordLabel")}
                <input
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </label>
              {error && (
                <p className="auth-notice auth-notice-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="button primary"
                type="submit"
                disabled={submitting}
              >
                {submitting ? t("creatingAccount") : t("createAccountButton")}
              </button>
            </form>
            <a
              href={`${API_BASE_URL}/auth/google`}
              className="button secondary google-sign-in"
            >
              {t("googleSignIn")}
            </a>
            <p className="auth-account-link">
              {t("alreadyHaveAccount")}{" "}
              <Link href="/login">{t("signInLink")}</Link>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
