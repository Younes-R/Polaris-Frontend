Auth & RBAC are now enabled on the NestJS API (JWT Bearer tokens). Update the frontend to match:

- Wire `getToken()` in `http.ts` to attach `Authorization: Bearer <access_token>` on requests (keep auth/RBAC checks as UX guards only; backend enforces).
- Update `/my-requests` to fetch from `GET /assignment-requests/me` instead of querying by `userId`.
- Enforce the role matrix from `auth_rbac_linking.md`:
  - `ADMIN` + `LAB_MEMBER`: `/catalog`, create assignment request, `/my-requests`.
  - `ADMIN` only: `/requests` (and review actions), `/inventory` (and all actions), `/acquisitions` (and all actions).
- Handle `401` by clearing the session and redirecting to login; handle `403` with an access-denied message without logging the user out.
- Run typecheck, targeted ESLint, and `git diff --check`, then stop for manual verification.
