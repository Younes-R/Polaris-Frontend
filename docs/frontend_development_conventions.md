# Frontend Development Conventions

This document collects the day-to-day conventions used in the Polaris frontend so new screens stay consistent with the existing codebase.

## Pages and components

- Routes live in `src/app` and follow the Next.js App Router layout (`page.tsx` per route).
- Interactive views declare `"use client"` at the top of the file. Server-only files should stay free of browser APIs.
- Reusable client-side logic belongs in `src/hooks` and should be prefixed with `use`.
- Shared presentation helpers belong under `src/lib` rather than inside route files.

## API access

- All HTTP calls go through the typed clients in `src/lib/api`; pages should not call `fetch` directly.
- The shared client in `src/lib/api/http.ts` attaches the bearer token and supports idempotency keys for resource events.
- Errors are surfaced as `ApiError`, which exposes status helpers such as `isValidationError`, `isNotFound`, and `isConflict`.
- When a response shape changes on the backend, update `src/lib/api/types.ts` and the matching client together.

## Authentication and roles

- The access token is kept in tab-scoped `sessionStorage` via `src/lib/auth/session.ts`.
- `AuthProvider` and `RoleGate` hide UI that a user cannot use, but they are convenience checks only: the NestJS API is the source of truth for authorization.

## Styling

- Styling uses plain CSS. Global tokens (`--background`, `--foreground`, `--primary`, ...) are defined in `src/app/globals.css`.
- Prefer the existing tokens and layout patterns over introducing a new styling library.

## Internationalization

- Translations are managed with `next-intl`. Locale configuration lives in `src/i18n`, and message catalogs live in `messages/en.json` and `messages/fr.json`.
- Add new keys to both catalogs in the same change so no locale falls back to a raw key.

## Checks before opening a pull request

1. `pnpm lint` — ESLint must pass.
2. `pnpm exec tsc --noEmit` — TypeScript must typecheck.
3. `pnpm build` — the production build must succeed.

Keeping these checks green before pushing avoids broken builds and keeps deployments predictable.
