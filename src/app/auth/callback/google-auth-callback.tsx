"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../../auth-provider";

export default function GoogleAuthCallback() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signInWithGoogle } = useAuth();
  const attemptedExchange = useRef(false);
  const redirectTimeout = useRef<number | null>(null);
  const [error, setError] = useState("");
  const code = searchParams.get("code");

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
        setError("Google sign-in could not be completed. Redirecting to sign in…");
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
      <h1>{error ? "Google sign-in failed" : "Completing Google sign-in"}</h1>
      <p>{error || "Please wait while we finish signing you in."}</p>
    </section>
  );
}
