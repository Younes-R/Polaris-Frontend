# Polaris Frontend — Two-Stage Approval, Account Management & i18n Spec

## 1. Context & Token-Saving Rules (READ FIRST)

- **Next.js App Router + `next-intl` (cookie-based, no URL-prefix routing) is ALREADY working.** Do **not** refactor routes into `[locale]/` and do **not** touch `src/app/auth/callback/*`.
- **No repo-wide exploration.** Open **only** the exact files listed below:
  - `src/lib/api/types.ts`, `src/lib/api/assignments.client.ts`, `src/lib/api/index.ts`, `src/lib/api/http.ts`
  - `src/lib/auth/session.ts`, `src/app/auth-provider.tsx`, `src/app/role-gate.tsx`, `src/app/site-header.tsx`
  - `src/app/polaris-types.ts`, `src/app/polaris-store.tsx`
  - `src/app/requests/page.tsx`, `src/app/my-requests/page.tsx`
  - `messages/en.json`, `messages/fr.json`
- **Philosophy: "Add, don't modify."** Preserve existing `ADMIN` and `LAB_MEMBER` flows; add `WAITING_ASSIGNMENT`, `INTERN`, supervisor review, and admin account management with minimal diffs.
- **Sync with backend:** Before finalizing API payloads, confirm exact route paths and DTO field names from the backend agent's output.

---

## 2. Shared Backend Contract

- `UserRole`: `'ADMIN' | 'LAB_MEMBER' | 'WAITING_ASSIGNMENT' | 'INTERN'`
- `User` fields: `userId`, `firstName`, `lastName`, `email`, `role`, `supervisorId?: number | null`
- `ResourceAssignmentRequestStatus`:
  - Existing: `'PENDING' | 'PARTIALLY_APPROVED' | 'APPROVED' | 'REFUSED' | 'CANCELED'`
  - Added: `'PENDING_SUPERVISOR' | 'PENDING_ADMIN'`
- `ResourceAssignmentRequest`:
  - ID field: `ResourceAssignmentRequestId` (**uppercase `R`**)
  - `reviewedByUserId?: number | null` (ADMIN final review)
  - `reviewedByUserId2?: number | null` (supervisor `LAB_MEMBER` stage-1 review)
- Endpoints to consume:
  - `GET /users` and `PATCH /users/:id/role` (`{ role, supervisorId? }`) — `ADMIN` only
  - Existing assignments list/create/admin-review endpoints (in `src/lib/api/assignments.client.ts`)
  - New supervisor review endpoint: `PATCH <assignments-base>/:id/supervisor-review` (`{ decision: 'APPROVE' | 'REFUSE' }`)

---

## 3. Exact File-by-File Changes

### A. Types & API Clients (`src/lib/api/*` & `src/app/polaris-types.ts`)

- Update `UserRole` and `ResourceAssignmentRequestStatus` enums/unions in `src/lib/api/types.ts` and `src/app/polaris-types.ts`.
- Add `supervisorId?: number | null` on user types and `reviewedByUserId2?: number | null` on assignment request types.
- Create **`src/lib/api/users.client.ts`** (and export from `src/lib/api/index.ts`):
  - `getUsers()` → `GET /users`
  - `updateUserRole(userId, payload)` → `PATCH /users/:id/role`
- In **`src/lib/api/assignments.client.ts`**:
  - Add `supervisorReviewAssignment(id, decision)` calling the new `PATCH /:id/supervisor-review` endpoint.

### B. `WAITING_ASSIGNMENT` Role Gate (`src/app/role-gate.tsx` & `src/app/site-header.tsx`)

- In **`src/app/role-gate.tsx`**:
  - If `user.role === 'WAITING_ASSIGNMENT'`, block access to catalog, inventory, acquisitions, requests, and my-requests views and render a clean translated "Account awaiting role assignment by an administrator" state (with logout button).
- In **`src/app/site-header.tsx`**:
  - `WAITING_ASSIGNMENT`: hide workspace nav links (keep app name, `LanguageToggle`, and logout).
  - `INTERN`: show the same nav links as the old `LAB_MEMBER` (e.g., `/catalog`, `/my-requests`).
  - `LAB_MEMBER`: keep existing links **plus** link to `/requests` so supervisors can review their interns' requests.
  - `ADMIN`: keep existing links **plus** new link to `/users` (account management).

### C. New Admin Account Management Page (`src/app/users/page.tsx`)

- Gate to `ADMIN` only via `role-gate.tsx`.
- List all users (`name`, `email`, `role`, current `supervisor`).
- For each user, allow the admin to:
  - Change `role` (`WAITING_ASSIGNMENT`, `INTERN`, `LAB_MEMBER`, `ADMIN`).
  - When `INTERN` is selected, **require** selecting a supervisor from the list of `LAB_MEMBER` users before saving.
  - Call `updateUserRole()` and refresh the list.

### D. Requests Pages (`src/app/requests/page.tsx` & `src/app/my-requests/page.tsx`)

- **`/my-requests` (`src/app/my-requests/page.tsx`):**
  - Available to both `INTERN` and `LAB_MEMBER`.
  - Render translated status badges for `PENDING_SUPERVISOR` and `PENDING_ADMIN` alongside existing statuses.
- **`/requests` (`src/app/requests/page.tsx`):**
  - Backend enforces query-level scoping; UI adapts actions by role:
    - **`ADMIN`:** Keep existing approval/refusal workflow for `PENDING_ADMIN` / `PENDING` requests (writes `reviewedByUserId`).
    - **`LAB_MEMBER` (supervisor):** Show requests from their interns; for `PENDING_SUPERVISOR` items, render **Approve** / **Refuse** actions calling `supervisorReviewAssignment()` (writes `reviewedByUserId2`). Keep their own submitted requests visible in `/my-requests`.

### E. Internationalization (`messages/en.json` & `messages/fr.json`)

- Add matching `en` and `fr` keys for:
  - Roles: `WAITING_ASSIGNMENT`, `INTERN`, `LAB_MEMBER`, `ADMIN`
  - Statuses: `PENDING_SUPERVISOR`, `PENDING_ADMIN`
  - Waiting-assignment blocked screen title & description
  - Account management page (`/users`): headings, role selector, supervisor picker, validation error when `INTERN` has no supervisor
  - Supervisor review buttons & confirmation/error messages

---

## 4. Verification Checklist

- [x] `WAITING_ASSIGNMENT` user sees the pending-assignment screen and cannot reach app pages.
- [x] `ADMIN` can open `/users`, assign `INTERN` (only with a `LAB_MEMBER` supervisor), and promote/change roles.
- [x] `INTERN` submits a request → sees `PENDING_SUPERVISOR` in `/my-requests`.
- [x] Supervisor `LAB_MEMBER` sees their intern's request in `/requests`, approves it → status becomes `PENDING_ADMIN`.
- [x] `ADMIN` sees the escalated request (and direct `LAB_MEMBER` requests) in `/requests` and completes final review.
- [x] Both `EN` and `FR` display cleanly with no missing translation keys in the console.
