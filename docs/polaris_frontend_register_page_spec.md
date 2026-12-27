# Polaris Frontend — `/register` Page Spec

## 1. Context & Token-Saving Rules (READ FIRST)

- **Next.js App Router + `next-intl` (cookie-based, no URL-prefix routing) is already working.** Do **not** touch `src/app/auth/callback/*` or move routes under `[locale]/`.
- **No repo-wide exploration.** Open **only** these exact files:
  - `src/app/login/page.tsx`, `src/app/login/login-error-banner.tsx`
  - `src/lib/api/auth.client.ts`, `src/lib/api/http.ts`, `src/lib/api/types.ts`, `src/lib/api/index.ts`
  - `src/app/auth-provider.tsx` (only if needed to see post-auth redirect/session handling)
  - `messages/en.json`, `messages/fr.json`
- **Philosophy: "Add, don't modify."** Reuse the existing `/login` styling, layout, and `LanguageToggle`. Do not alter existing login or Google OAuth behavior.

## 2. Backend Contract (`POST /auth/register`)

- **Endpoint:** `POST /auth/register`
- **Expected body (match `CreateUserDto`):**
  - `firstName: string`
  - `lastName: string`
  - `email: string`
  - `password: string`
  - `phoneNumber?: number` (optional — include only if your backend DTO expects/accepts it)
- New accounts are created with role **`WAITING_ASSIGNMENT`** on the backend.

## 3. Exact File-by-File Changes

### A. API Client (`src/lib/api/auth.client.ts`)

- Add a `register(payload: RegisterPayload)` helper calling **`POST /auth/register`** via the existing `http` client.
- Export `RegisterPayload` (or add it to `src/lib/api/types.ts`).
- Do **not** change existing `login` or Google OAuth helpers.

### B. New Page (`src/app/register/page.tsx`)

- Mirror the layout and visual style of `src/app/login/page.tsx` (including `LanguageToggle`).
- Form fields:
  - First name (required)
  - Last name (required)
  - Email (required, `type="email"`)
  - Password (required, `type="password"`, minimal length check matching backend validation)
  - Confirm password (client-side match check only; do not send to backend)
- States & UX:
  - Inline validation error messages (translated via `next-intl`).
  - Disable submit button and show loading label while submitting.
  - Handle backend error responses cleanly (e.g., `409 Conflict` for duplicate email, generic fallback for network/server errors).
- On success:
  - Show a clear translated confirmation message telling the user their account was created and is awaiting role assignment (`WAITING_ASSIGNMENT`) by an administrator, with a button/link back to `/login`.
  - _(Do **not** auto-redirect to `/catalog` since new accounts are `WAITING_ASSIGNMENT`.)_
- Include a link at the bottom: "Already have an account? Sign in" → `/login`.

### C. Link from Login (`src/app/login/page.tsx`)

- Add a minimal link at the bottom of the login form: "Don't have an account? Create one" → `/register`.

### D. Internationalization (`messages/en.json` & `messages/fr.json`)

Add matching `en` and `fr` keys under `auth` (or a new `register` namespace):

- `registerTitle`, `registerSubtitle`
- `firstNameLabel`, `lastNameLabel`, `emailLabel`, `passwordLabel`, `confirmPasswordLabel`
- `createAccountButton`, `creatingAccount`
- `passwordMismatchError`, `emailAlreadyInUseError`, `registerGenericError`
- `registerSuccessTitle`, `registerSuccessMessage` (mentioning admin role assignment / `WAITING_ASSIGNMENT`)
- `alreadyHaveAccount`, `signInLink`, `noAccountYet`, `createAccountLink`

## 4. Verification Checklist

- [x] `/register` renders cleanly in both `EN` and `FR` with no missing translation keys.
- [x] Submitting mismatched passwords shows a client-side error without calling the API.
- [x] Submitting an existing email shows a clear error banner.
- [x] Submitting a valid new account calls `POST /auth/register`, creates the user as `WAITING_ASSIGNMENT`, and displays the success / awaiting-assignment confirmation with a link to `/login`.
- [x] `/login` has a working link to `/register`, and existing login + Google OAuth remain unchanged.
