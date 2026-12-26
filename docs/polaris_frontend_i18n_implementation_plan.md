# Polaris Frontend — Internationalization (i18n) Plan (`en` / `fr`)

## Goal

Add English (`en`) and French (`fr`) language support to the Polaris Next.js (App Router) frontend using **`next-intl` in "without i18n routing" mode** (cookie-persisted locale toggle).

### Constraints & Principles

- **No URL-prefix routing:** Do **not** create a `[locale]/` folder, do **not** add locale middleware/redirects, and do **not** change existing `<Link href="...">` paths.
- **Preserve OAuth routes:** `${FRONTEND_URL}/auth/callback` and all existing routes must remain untouched.
- **SSR-first, zero flash:** Read the `NEXT_LOCALE` cookie on the server in `src/i18n/request.ts` so the first paint renders in the user's chosen language.
- **Minimal refactoring:** Extract UI strings incrementally by section without altering business logic, API calls, or component behavior.

---

## Step 1 — Install Dependency & Configure Plugin

1. Install `next-intl`:
   ```bash
   npm install next-intl
   ```
2. Wrap `next.config.ts` (or `next.config.mjs`) with `createNextIntlPlugin`:

   ```ts
   import createNextIntlPlugin from "next-intl/plugin";

   const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

   const nextConfig = {
     // keep existing config intact
   };

   export default withNextIntl(nextConfig);
   ```

---

## Step 2 — Folder Structure & Message Dictionaries

Create the following files:

- `messages/en.json` — default English messages
- `messages/fr.json` — French translations (keep exact same key structure as `en.json`)
- `src/i18n/config.ts` — shared constants/types
- `src/i18n/request.ts` — `next-intl` server request config
- `src/i18n/locale-actions.ts` — Server Action to persist `NEXT_LOCALE`

### `src/i18n/config.ts`

```ts
export const locales = ["en", "fr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";
```

### `src/i18n/request.ts`

```ts
import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, LOCALE_COOKIE_NAME, locales, type Locale } from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  const locale: Locale = locales.includes(rawLocale as Locale) ? (rawLocale as Locale) : defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
```

### `src/i18n/locale-actions.ts`

```ts
"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE_NAME, locales, type Locale } from "./config";

export async function setLocaleAction(nextLocale: Locale) {
  if (!locales.includes(nextLocale)) {
    return;
  }
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, nextLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
  });
}
```

### Example Dictionary Structure (`messages/en.json` & `messages/fr.json`)

Organize keys by feature/namespace so Server and Client Components stay clean:

```json
{
  "common": {
    "appName": "Polaris",
    "save": "Save",
    "cancel": "Cancel",
    "loading": "Loading...",
    "actions": "Actions",
    "status": "Status"
  },
  "nav": {
    "catalog": "Catalog",
    "requests": "Requests",
    "profile": "Profile",
    "logout": "Log out"
  },
  "auth": {
    "loginTitle": "Sign in to Polaris",
    "emailLabel": "Email",
    "passwordLabel": "Password",
    "signInButton": "Sign in",
    "googleSignIn": "Continue with Google"
  }
}
```

---

## Step 3 — Wire `NextIntlClientProvider` into Root Layout

Update `src/app/layout.tsx`:

```tsx
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider
          locale={locale}
          messages={messages}
        >
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
```

---

## Step 4 — Build the `EN | FR` Language Toggle Component

Create `src/components/LanguageToggle.tsx` (`'use client'`):

- Uses `useLocale()` from `next-intl` to highlight the active language.
- Calls `setLocaleAction(nextLocale)` inside `useTransition()` (or `await`), then calls `router.refresh()` from `next/navigation` so all Server and Client Components re-render with the new locale.
- Place it in the main navigation bar/header and on the login page.

---

## Step 5 — Incremental String Extraction (Rollout Order)

Extract hardcoded user-facing strings into `messages/en.json` and `messages/fr.json` in this order:

1. **App Shell & Navigation:** Sidebar/header links, buttons, footer, empty states.
2. **Auth Pages:** Login, register, OAuth callback loading/error states.
3. **Catalog & Resource Models:** Headings, search placeholders, filters, table headers, detail modals.
4. **Assignment Requests & Admin Review:** Request form labels, status badges (map enum values like `PENDING`, `APPROVED`, `REJECTED` to translation keys), date fields.
5. **Toasts, Validation & Error Messages:** Form validation hints, generic API error fallbacks.

### Rules for Component Usage

- **Server Components:** `const t = await getTranslations('namespace');`
- **Client Components:** `const t = useTranslations('namespace');`
- **Dates & Numbers:** Use `useFormatter()` / `getFormatter()` from `next-intl` (e.g., for `neededByDate` and `returnDate`) instead of hardcoded date strings.
- **Backend Errors:** Never pass raw backend error messages directly as keys without a safe fallback.

---

## Step 6 — Verification Checklist

- [x] App builds cleanly (`npm run build`) with no TypeScript or Next.js errors.
- [x] Toggling `EN` ↔ `FR` updates both Server Components and Client Components without a full page crash.
- [x] Refreshing the browser preserves the selected language via `NEXT_LOCALE` cookie with no English-to-French flash.
- [x] All routes (especially `/auth/callback` for Google OAuth) remain unchanged and functional.
- [x] Both `messages/en.json` and `messages/fr.json` have identical keys (no missing-message warnings in console).
- [x] French labels fit cleanly inside buttons, nav items, and table headers (check for text wrapping/overflow since French is ~15–25% longer).
