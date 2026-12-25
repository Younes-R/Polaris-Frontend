# Google OAuth2/OIDC Frontend Handoff (Next.js)

## Context

The NestJS backend now handles Google OAuth2/OIDC Authorization Code flow with PKCE:

1. User clicks **Sign in with Google** on `/login`, which navigates (full browser redirect) to `GET ${NEXT_PUBLIC_API_URL}/auth/google`. _(Already added to `/login`.)_
2. Backend handles the Google callback, verifies the OIDC ID token, creates/links the `User` (`googleSub`), and redirects the browser back to:
   ```text
   ${FRONTEND_URL}/auth/callback?code=<single-use-exchange-code>
   ```
   (Or on failure: `${FRONTEND_URL}/login?error=<reason>`.)
3. The frontend must swap that single-use `code` for the standard JWT `access_token` via `POST /auth/google/exchange`.

## Your Tasks

### 1. Create the `/auth/callback` route

Add a client page at `src/app/auth/callback/page.tsx` (or match the project's existing App/Pages Router convention):

- Read the `code` query param from the URL (`useSearchParams`).
- If `code` is missing, redirect to `/login?error=missing_code`.
- Guard against React StrictMode double-invocation using a `useRef(false)` flag so the **single-use** exchange code is only sent once.
- Send:

  ```http
  POST ${NEXT_PUBLIC_API_URL}/auth/google/exchange
  Content-Type: application/json

  { "code": "<code>" }
  ```

- **Important:** Exclude `/auth/google/exchange` from any global `401` auto-redirect interceptor (same as `/auth/login`), so errors are handled cleanly on the callback page.

### 2. Reuse existing session & role logic

- On `200 OK`, the response body is `{ access_token: string }`.
- Store `access_token` in the **same** tab-scoped `sessionStorage` key and via the **same** auth context/helper used by standard email/password login.
- Let the existing auth flow fetch `GET /auth/profile` to hydrate the user and UI role (`ADMIN` or `LAB_MEMBER`).
- Redirect to `/catalog` on success (or the app's existing post-login default route).

### 3. Error handling on `/login` and `/auth/callback`

- On `/auth/callback`, if the exchange fails or expires, display a brief error message and redirect to `/login?error=google_auth_failed`.
- On `/login`, if an `error` query param is present (e.g., `google_auth_failed`, `missing_code`, or Google's `access_denied`), show a friendly, non-blocking error banner.

### 4. Keep environment & types aligned

- Confirm `NEXT_PUBLIC_API_URL` points to the NestJS API origin (e.g., `http://localhost:3000`).
- Do **not** decode the JWT manually or hardcode roles; keep relying on `GET /auth/profile` and existing UI-only role guards.

## Verification Checklist

- [x] Clicking **Sign in with Google** redirects to Google and returns to `/auth/callback?code=...`.
- [x] Only one `POST /auth/google/exchange` request is fired (even in React StrictMode).
- [x] `access_token` is saved to `sessionStorage` using the existing key.
- [x] `GET /auth/profile` succeeds and `/catalog` renders with the correct role-based nav.
- [x] Navigating to `/auth/callback` with no `code` or an expired `code` redirects to `/login?error=...` with a visible message.
