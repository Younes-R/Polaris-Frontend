# Polaris Frontend

Polaris is a lab inventory and equipment-request application. This repository contains the web frontend, built with the Next.js App Router, React, and TypeScript. It connects to the separate Polaris NestJS API for authentication, inventory data, requests, stock movements, and acquisitions.

## Features

- Browse lab resources and their availability in the catalog.
- Create multi-item assignment requests and track their status.
- Review requests and select stock to fulfill approved items.
- Manage inventory, returns, and resource event history.
- Register acquisitions and onboard resources with optional initial stock.
- Sign in with email/password or Google; the API supplies the user's role.
- Show role-appropriate navigation and protect management screens with UI guards.

### Routes and roles

| Route | Access |
| --- | --- |
| `/login` | Public sign-in page |
| `/auth/callback` | Google sign-in callback |
| `/catalog` | `ADMIN`, `LAB_MEMBER` |
| `/my-requests` | `ADMIN`, `LAB_MEMBER` |
| `/requests` | `ADMIN` |
| `/inventory` | `ADMIN` |
| `/acquisitions` | `ADMIN` |

Frontend role checks improve the user experience; the backend remains responsible for enforcing authorization.

## Requirements

- Node.js compatible with the installed Next.js version
- pnpm (the repository declares `pnpm@11.9.0`)
- A running Polaris NestJS API

## Local development

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create `.env.local` from `.env.example` and set the API origin:

   ```dotenv
   NEXT_PUBLIC_API_URL=http://localhost:3000
   ```

   This should point to the NestJS API, not the frontend. The API URL is exposed to the browser and is used for API requests and the Google sign-in redirect. Restart the frontend dev server after changing it.

3. Start the frontend. If the API uses port `3000`, run the frontend on a different port:

   ```bash
   pnpm dev -- --port 3001
   ```

4. Open [http://localhost:3001](http://localhost:3001).

Google sign-in also requires the API's Google OAuth configuration and frontend callback URL to match the backend setup. See the [Google OAuth handoff](docs/google_oauth_frontend_handoff.md).

## Available scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Next.js development server |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Run ESLint |
| `pnpm exec tsc --noEmit` | Run the TypeScript typecheck |

## API integration

API clients and shared request handling live under [`src/lib/api`](src/lib/api). The shared client attaches the session's bearer token and supports idempotency keys for resource events. User access tokens are stored in tab-scoped session storage.

The frontend expects the API to provide the routes and response shapes described in [`docs/api-json.json`](docs/api-json.json). Authentication and role behavior are documented in [`docs/auth_rbac_linking.md`](docs/auth_rbac_linking.md), and the end-to-end flow history is in [`docs/build-plan.md`](docs/build-plan.md).

## Repository layout

```text
src/
  app/       Next.js routes, layouts, auth provider, and UI
  hooks/     Shared client-side hooks
  lib/api/   Typed API clients and HTTP handling
  lib/auth/  Session token helpers
docs/        API contract and implementation guides
```
