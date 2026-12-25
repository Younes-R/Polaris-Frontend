"use client";

import { useSearchParams } from "next/navigation";

const errorMessages: Record<string, string> = {
  access_denied:
    "Google sign-in was cancelled. You can try again or use your lab account.",
  missing_code: "Google sign-in did not return a code. Please try again.",
  google_auth_failed:
    "Google sign-in could not be completed. Please try again.",
};

export default function LoginErrorBanner() {
  const reason = useSearchParams().get("error");
  if (!reason) return null;

  return (
    <p className="auth-notice auth-notice-error" role="status">
      {errorMessages[reason] ??
        "Google sign-in could not be completed. Please try again."}
    </p>
  );
}
