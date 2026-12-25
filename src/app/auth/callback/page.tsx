import { Suspense } from "react";
import GoogleAuthCallback from "./google-auth-callback";

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<p role="status">Completing Google sign-in…</p>}>
      <GoogleAuthCallback />
    </Suspense>
  );
}
