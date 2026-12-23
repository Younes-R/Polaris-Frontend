# Polaris Frontend-to-Backend Linking Plan (Global Agent Guide)

**Purpose:** Replace all Next.js frontend mock stores with live calls to the NestJS backend API, one flow at a time, using a single centralized TypeScript API client.

**Sources of Truth:**

- `build-plan.md` (routes, UI behavior, review fixes)
- `api-json.json` (OpenAPI 3.0 spec — exact DTOs and paths)
- `assignments_module_api_integration_guide.md` (Flow 1 & 2 rules)
- `flow_3_api_integration_guide.md` & `flow_3_api_client_implementation_guide.md` (Flow 3 & `Idempotency-Key` rules)

---

## 0. Global Rules for the VS Code Agent

1. **Auth/RBAC are currently disabled on the backend.** Do not block routes with login screens or hardcode fake auth errors. Leave a single `getToken?: () => string | null` hook inside the shared HTTP client so Google OIDC/RBAC can be wired in one place later.
2. **Work one phase at a time.** Complete the **Stop & Verify** checklist at the end of each phase before modifying files for the next phase.
3. **No scattered `fetch()` calls.** All API calls, endpoint paths, JSON parsing, `ApiError` handling, and `Idempotency-Key` headers must live under `src/lib/api/`.
4. **Preserve exact backend spellings & casings** (do not "fix" typos in API contracts):
   - `SerialiazedStock`, `serialiazedStockId`, `serialiazedStockIds`, `serialiazedStocks`
   - `ResourceAssignmentRequestId`, `AssignmentRequestItemId` (PascalCase PKs)
   - `CANCELED` (single `L`)
   - Enums are **UPPERCASE** on the backend: `SERIALIZED`, `BULK`, `IN_SERVICE`, `OUT_OF_SERVICE`, `IN_MAINTENANCE`, `BREAKDOWN`, `REPAIR`, `PREVENTIVE_MAINTENANCE`, `PENDING`, `PARTIALLY_APPROVED`, `APPROVED`, `REFUSED`, `CANCELED`.
5. **Preserve UI review fixes from `build-plan.md`:**
   - `/catalog`: show visual confirmation when clicking **Add to Bundle** and reset the quantity input.
   - `/requests` & `/my-requests`: short fulfillment (assigning fewer than requested) marks the bundle as `PARTIALLY_APPROVED`.
   - `/my-requests`: show status badge **only at the bundle level**, not on individual line items.
   - `/inventory` (**Add New Resource** modal): keep Step 1 → Step 2 transition decoupled from form submission so Step 2 always runs before `POST /resources/with-stock`.

---

## 1. Phase 0 — Central API Client Foundation

### Recommended Structure

```text
src/
  lib/
    api/
      http.ts                 # createHttpClient(), ApiError, auth/idempotency headers
      types.ts                # Shared DTOs/enums aligned with api-json.json
      index.ts                # Configured singleton exporting domain clients
      resources.client.ts     # /resources, /resources/with-stock
      items.client.ts         # /items, /items/serialized, /items/bulk, /items/:id/events
      assignments.client.ts   # /assignment-requests & review/return actions
      acquisitions.client.ts  # /acquisitions
  hooks/
    useResourceEventDraft.ts  # Per-draft Idempotency-Key UUID lifecycle
```

### Environment Config

- Use `NEXT_PUBLIC_API_URL` (e.g., `http://localhost:3000`).
- Instantiate one shared client in `src/lib/api/index.ts` passing `baseUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'`.

### `http.ts` Contract

- Reuse the exact `ApiError` class (`isValidationError` for `400`, `isNotFound` for `404`, `isConflict` for `409`) and `createHttpClient()` wrapper from `flow_3_api_client_implementation_guide.md`.
- Inject `Content-Type: application/json` only when `body !== undefined`.
- Inject `Authorization: Bearer <token>` when `getToken?.()` returns a value.
- Inject `Idempotency-Key: <uuid>` when `options.idempotencyKey` is provided.

### Stop & Verify — Phase 0

- [x] `src/lib/api/` compiles cleanly with `tsc --noEmit`.
- [x] `NEXT_PUBLIC_API_URL` is configured in `.env.local` (and no hardcoded `localhost:3000` URLs exist in UI components).
- [x] Zero raw `fetch()` calls remain in `src/lib/api/` consumers yet.

---

## 2. Phase 1 — Catalog & Request Submission (Flow 1)

**Routes:** `/catalog`, `/my-requests`

| UI Action                          | Endpoint                          | Key Notes                                                                                                                                                                                                       |
| :--------------------------------- | :-------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Load catalog with availability     | `GET /resources/with-stock`       | Returns `ResourceModel` + `stock` summary (`availableUnits`, `totalUnits`, `totalQuantity`, `isLowStock`).                                                                                                      |
| Submit request bundle              | `POST /assignment-requests`       | Body: `{ purpose, location, neededByDate, returnDate, items: [{ resourceModelId, requestedQuantity }] }`. Note: `location`, `neededByDate`, `returnDate` are **required** ISO strings in `CreateAssignmentDto`! |
| Load user's requests               | `GET /assignment-requests`        | Optional query: `?userId=1&status=...`.                                                                                                                                                                         |
| Cancel / delete unapproved request | `DELETE /assignment-requests/:id` | Disable for `APPROVED`; handle `409 Conflict` gracefully.                                                                                                                                                       |

### Stop & Verify — Phase 1

- [x] `/catalog` renders live resources from `GET /resources/with-stock` with accurate `availableUnits` / `totalQuantity`.
- [x] Submitting a multi-item bundle from the drawer calls `POST /assignment-requests` and appears at the top of `/my-requests`.
- [x] `/my-requests` shows status **only** on the request card header (not per item).
- [x] Bundle draft confirmation & quantity reset still work after adding an item.

---

## 3. Phase 2 — Manager Review & Fulfillment (Flow 2)

**Routes:** `/requests`, `/inventory`

| UI Action                     | Endpoint                               | Key Notes                                                                     |
| :---------------------------- | :------------------------------------- | :---------------------------------------------------------------------------- |
| Load incoming requests        | `GET /assignment-requests`             | Optional `?status=PENDING` filter.                                            |
| Load single request details   | `GET /assignment-requests/:id`         | Always read real global `AssignmentRequestItemId` values from the response.   |
| Load inventory stock rows     | `GET /items`                           | Provides `serialiazedStockId` / `bulkStockId` rows for fulfillment selection. |
| Load inventory model overview | `GET /resources/with-stock`            | Powers stock counts and low-stock badges.                                     |
| Save review decisions         | `POST /assignment-requests/:id/review` | Body: `{ decisions: ReviewAssignmentItemDto[] }`.                             |

### `ReviewAssignmentItemDto` Rules

- `decision`: `"APPROVED" | "REFUSED"`
- **If `SERIALIZED` & `APPROVED`:** send `serialiazedStockIds: number[]` (count must match `requestedQuantity`; units must be `IN_SERVICE` and `isAssigned === false`).
- **If `BULK` & `APPROVED`:** send `approvedQuantity` (`1..requestedQuantity`). Optionally pass `bulkDeductions: [{ bulkStockId, quantity }]` (sum must equal `approvedQuantity`); omit for automatic FIFO deduction.
- **If `409 Conflict`:** display the server message, then refetch both `GET /assignment-requests/:id` and `GET /items`.

### Stop & Verify — Phase 2

- [x] Approving a serialized item marks those specific `SerialiazedStock` units as assigned on `/inventory`.
- [x] Approving a bulk item decrements `BulkStock.quantity` and updates low-stock badges on `/inventory`.
- [x] Partial approval (refusing one item or short-fulfilling quantity) sets bundle status to `PARTIALLY_APPROVED`.
- [x] Finalized (`APPROVED`, `REFUSED`) and `CANCELED` requests render read-only.

---

## 4. Phase 3 — Returns & Idempotent Resource Events (Flow 3)

**Routes:** `/inventory` (Active Loans / Returns tab & Log Event modals)

| UI Action                       | Endpoint                                                                  | Key Notes                                                                                                                              |
| :------------------------------ | :------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------- |
| Return a `SERIALIZED` unit      | `POST /assignment-requests/:requestId/items/:itemId/units/:unitId/return` | Body: `{ state?: 'IN_SERVICE' \| 'OUT_OF_SERVICE' \| 'IN_MAINTENANCE' }`. Use `AssignmentUnit.unitId`, **never** `serialiazedStockId`. |
| Return partial/full `BULK` unit | `POST /assignment-requests/:requestId/items/:itemId/units/:unitId/return` | Body: `{ quantityToReturn: number }` (integer `>= 1`). Use `AssignmentUnit.unitId`, **never** `bulkStockId`.                           |
| Log standalone/return event     | `POST /items/:id/events`                                                  | `:id` is `serialiazedStockId`. Send `Idempotency-Key: <uuid>` via `useResourceEventDraft`.                                             |

### `Idempotency-Key` Rules

- Generate one `crypto.randomUUID()` per draft submission inside `useResourceEventDraft`, **never** inside an `onClick` handler.
- Keep the same key across retries of the same draft; rotate only after confirmed success, discard, or switching `serializedStockId`.
- Treat `replayed: true` identically to a fresh commit (do not append duplicate rows).

### Stop & Verify — Phase 3

- [x] Returning a working `SERIALIZED` unit clears `isAssigned` and sets `state = IN_SERVICE`.
- [x] Returning a damaged unit clears `isAssigned` and keeps it out of fulfillment (`OUT_OF_SERVICE` or `IN_MAINTENANCE`).
- [x] Partial `BULK` return increments `BulkStock.quantity` without closing the unit until `fullyReturned === true`.
- [x] Logging an event with `useResourceEventDraft` sends `Idempotency-Key` and handles `replayed: true` without duplicating UI rows.

---

## 5. Phase 4 — Acquisitions & Restocking (Flow 4)

**Routes:** `/acquisitions`, `/inventory`

| UI Action                      | Endpoint                | Key Notes                                                                       |
| :----------------------------- | :---------------------- | :------------------------------------------------------------------------------ |
| List acquisitions              | `GET /acquisitions`     | Ordered by `createdAt DESC`, includes `resourceModel`.                          |
| Get single acquisition         | `GET /acquisitions/:id` | Returns record with `resourceModel`.                                            |
| Register composite acquisition | `POST /acquisitions`    | Single atomic transaction for existing **or** new `ResourceModel` + stock rows. |

### `CreateAcquisitionDto` Rules

- **XOR model source:** send `resourceModelId` **OR** `newModel` (never both, never neither).
- **`defaultLocation` is required** in the request DTO (used as a fallback for rows omitting `location`; not stored on the `Acquisition` table).
- **Schema constraints:**
  - `newModel` requires `name`, `description`, `trackingType`, `lowQuantityThreshold`.
  - `bulkKits[]` requires `serialNumber` (non-nullable in `schema.prisma`) and `numberOfPieces >= 1`.
  - `serializedItems[]` requires `serialNumber`.

### Stop & Verify — Phase 4

- [x] `/acquisitions` hydrates from `GET /acquisitions`.
- [x] Creating an acquisition for an **existing** model updates stock counts on `/inventory`.
- [x] Creating an acquisition for a **new** model creates the model, acquisition, and stock rows atomically.
- [x] Mismatched payload errors (`400`) show inline feedback without corrupting state.

---

## 6. Phase 5 — Resource Onboarding with Optional Initial Stock (Flow 5)

**Routes:** `/inventory` (**Add New Resource** 2-step modal)

| UI Action                        | Endpoint                     | Key Notes                                                    |
| :------------------------------- | :--------------------------- | :----------------------------------------------------------- |
| Create model (+ optional stock)  | `POST /resources/with-stock` | Atomic onboarding **without** creating an `Acquisition` row. |
| Flat model dropdowns (if needed) | `GET /resources`             | Lightweight list of `ResourceModel` records.                 |

### `CreateResourceWithStockDto` Rules

- Required: `name`, `description`, `trackingType`, `lowQuantityThreshold`.
- Optional: `defaultLocation` (required if any initial stock row omits `location`), `serializedItems` (for `SERIALIZED`), `bulkKits` (for `BULK`, each `serialNumber` required and `numberOfPieces >= 1`).
- If the Step 2 toggle ("Add existing on-hand stock now?") is off, omit `serializedItems` and `bulkKits`.

### Stop & Verify — Phase 5

- [x] Step 1 "Continue" transitions to Step 2 without firing `POST /resources/with-stock`.
- [x] Saving with initial stock toggle OFF creates the `ResourceModel` alone (no `Acquisition` row).
- [x] Saving with initial stock toggle ON creates the `ResourceModel` and stock rows atomically, visible immediately on `/inventory` and `/catalog`.
- [x] All mock store writes have been removed and replaced by API calls + cache invalidation/refetch.

---

## 7. Final Cleanup Checklist

- [x] Run `npm run build` / `tsc --noEmit` — zero TypeScript or Next.js build errors.
- [x] Verify no mock data arrays are still imported by `/catalog`, `/my-requests`, `/requests`, `/inventory`, or `/acquisitions`.
- [x] Update `build-plan.md` Progress & Change Log once all 5 phases pass manual verification.
