"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "../../auth-provider";

export default function GoogleAuthCallback() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("auth");
  const tRef = useRef(t);
  const { signInWithGoogle } = useAuth();
  const attemptedExchange = useRef(false);
  const redirectTimeout = useRef<number | null>(null);
  const [error, setError] = useState("");
  const code = searchParams.get("code");

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (attemptedExchange.current) {
      return () => {
        if (redirectTimeout.current !== null) {
          window.clearTimeout(redirectTimeout.current);
        }
      };
    }
    attemptedExchange.current = true;

    if (!code) {
      router.replace("/login?error=missing_code");
      return;
    }

    void signInWithGoogle(code)
      .then(() => router.replace("/catalog"))
      .catch(() => {
        setError(tRef.current("callbackFailure"));
        redirectTimeout.current = window.setTimeout(
          () => router.replace("/login?error=google_auth_failed"),
          1800,
        );
      });

    return () => {
      if (redirectTimeout.current !== null) {
        window.clearTimeout(redirectTimeout.current);
      }
    };
  }, [code, router, signInWithGoogle]);

  return (
    <section className="auth-message" aria-live="polite">
      <h1>
        {error ? t("callbackFailureTitle") : t("callbackLoadingTitle")}
      </h1>
      <p>{error || t("callbackLoading")}</p>
    </section>
  );
}
