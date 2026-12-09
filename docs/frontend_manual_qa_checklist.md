# Frontend Manual QA Checklist

Use this checklist before merging UI changes or demoing the app. Run it against a real backend instance, with test accounts for each role (`ADMIN`, `LAB_MEMBER`, `INTERN`, and a freshly registered user in `WAITING_ASSIGNMENT`).

## 1. Authentication and session

- [ ] `/register` creates an account and lands the user in the app.
- [ ] `/login` works with email and password, and redirects back to the `returnTo` page when present.
- [ ] Invalid credentials show a readable error banner instead of failing silently.
- [ ] "Sign in with Google" starts the backend OAuth flow and returns through `/auth/callback`.
- [ ] Signing out clears the session token and returns to `/login`.
- [ ] Opening a protected route while signed out redirects to `/login?returnTo=...`.
- [ ] Opening a new tab without a token behaves as signed out (the token is tab-scoped).
- [ ] Stopping the API shows the session-verification error with a working Retry button on protected pages.

## 2. Role-based navigation and access

- [ ] `ADMIN` sees Catalog, My Requests, Request Queue, Inventory, Acquisitions, and Accounts in the header.
- [ ] `LAB_MEMBER` sees Catalog, My Requests, and Request Queue only.
- [ ] `INTERN` sees Catalog and My Requests only.
- [ ] A `WAITING_ASSIGNMENT` user is blocked by the role gate and offered Sign out.
- [ ] Manually visiting an admin-only route (`/inventory`, `/acquisitions`, `/users`) as a non-admin shows the access-denied overlay.
- [ ] Manually visiting `/requests` as an `INTERN` shows the access-denied overlay.
- [ ] No denied page content leaks behind the overlay or through keyboard focus.

## 3. Catalog and request submission

- [ ] `/catalog` lists resources with availability counts and opens the resource detail page.
- [ ] Both serialized and bulk resources can be added to the request bundle.
- [ ] Removing an item from the bundle updates the totals correctly.
- [ ] Submitting a request with valid dates succeeds and shows confirmation feedback.
- [ ] Missing required fields or an invalid date range blocks submission with a clear message.
- [ ] The new request appears on `/my-requests` with its items and status.

## 4. My Requests

- [ ] All request statuses render with the expected label: `PENDING`, `PENDING_SUPERVISOR`, `PENDING_ADMIN`, `PARTIALLY_APPROVED`, `APPROVED`, `REFUSED`, `CANCELED`.
- [ ] Intern requests show the pending supervisor/admin stages correctly.
- [ ] Partially approved requests show per-item statuses (approved, refused, pending).
- [ ] Submitted dates (`neededByDate`, `returnDate`, `createdAt`) are formatted and localized correctly.
- [ ] Refreshing the page preserves the same data from the API.

## 5. Request queue (reviewers)

- [ ] Reviewers can open pending requests and see requester details, purpose, and line items.
- [ ] Approving or refusing individual items updates the request status to the expected value.
- [ ] Stock selection for approved serialized and bulk items matches available quantities.
- [ ] Cancelling or deleting a request follows backend rules, and rejected actions surface the API error.

## 6. Inventory and returns

- [ ] `/inventory` shows active loans and lets a working-order return be registered.
- [ ] Returning a serialized unit updates its state and records a return-time event.
- [ ] Returning bulk pieces updates the remaining quantity as expected.
- [ ] Standalone equipment events can be logged with an idempotency key.
- [ ] Submitting the same event twice does not create duplicates.
- [ ] Event history displays newest events with readable timestamps.

## 7. Acquisitions

- [ ] `/acquisitions` walks through the three-step form (model, stock rows, review).
- [ ] Existing and new resource models both work.
- [ ] Serialized units and bulk kits can be combined in one acquisition.
- [ ] Duplicate serial tags trigger a warning before submission.
- [ ] Completing the acquisition creates the stock and shows it under Inventory.

## 8. Accounts (`/users`)

- [ ] The account list loads with names, emails, and current roles.
- [ ] Changing a user's role persists after a reload.
- [ ] Assigning a supervisor to an intern persists after a reload.
- [ ] Invalid role/supervisor combinations show the backend error message.

## 9. Localization

- [ ] Switching between English and French updates navigation, forms, tables, and status labels.
- [ ] The chosen locale survives a page reload (`NEXT_LOCALE` cookie).
- [ ] No raw translation keys or untranslated strings appear in either locale.

## 10. Layout and usability

- [ ] Pages remain usable on a narrow viewport (tables scroll, dialogs fit, buttons stay reachable).
- [ ] Interactive controls are reachable and operable with the keyboard.
- [ ] Loading, empty, and error states are shown for every data-driven view.
- [ ] Changing `NEXT_PUBLIC_API_URL` requires a dev-server restart, and the docs say so.
