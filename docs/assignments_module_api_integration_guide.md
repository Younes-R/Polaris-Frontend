# Assignments Module — Backend API & Frontend Integration Guide

This document describes the NestJS `assignments` module for Project Polaris, covering its REST endpoints, atomic `review()` service logic, validation/error contracts, and frontend integration requirements.

---

## 1. Domain & Database Context

The module manages `ResourceAssignmentRequest` bundles and their child `AssignmentRequestItem` line items, backed by PostgreSQL via Prisma (`src/generated/prisma`).

### Key Models
* **`ResourceAssignmentRequest`**:
  * `ResourceAssignmentRequestId` (`Int`, PK, autoincrement)
  * `userId` (`Int`, FK → `User`) — requester
  * `purpose` (`String`), `location` (`String`)
  * `status` (`ResourceAssignmentRequestStatus`: `PENDING`, `PARTIALLY_APPROVED`, `APPROVED`, `REFUSED`, `CANCELED`)
  * `neededByDate` (`DateTime`), `returnDate` (`DateTime`)
  * `reviewedByUserId` (`Int?`, FK → `User`) — nullable until reviewed
  * `createdAt` (`DateTime`)
  * `assignmentRequestItems` (`AssignmentRequestItem[]`, cascade delete)
* **`AssignmentRequestItem`**:
  * `AssignmentRequestItemId` (`Int`, PK, autoincrement — **global auto-increment**, not per-request)
  * `resourceModelId` (`Int`, FK → `ResourceModel`)
  * `resourceAssignmentRequestId` (`Int`, FK → `ResourceAssignmentRequest`, `onDelete: Cascade`)
  * `requestedQuantity` (`Int`)
  * `status` (`ItemStatus`: `PENDING`, `APPROVED`, `REFUSED`)
* **`SerialiazedStock`**: *(note exact schema spelling)*
  * `serialiazedStockId` (`Int`, PK), `serialNumber` (`String`), `location` (`String`)
  * `state` (`SerialiazedStockState`: `IN_SERVICE`, `OUT_OF_SERVICE`, `IN_MAINTENANCE`)
  * `isAssigned` (`Boolean`, default `false`)
  * `resourceModelId` (`Int`)
* **`BulkStock`**:
  * `bulkStockId` (`Int`, PK), `serialNumber` (`String`), `location` (`String`)
  * `quantity` (`Int`)
  * `resourceModelId` (`Int`)

---

## 2. API Endpoints (`AssignmentsController`)

Base path: `/assignment-requests`  
Validation: Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`).

### `POST /assignment-requests`
Creates a new assignment request bundle with one or more resource items inside a single Prisma transaction.

* **Auth / User ID:** Currently falls back to `req.user?.userId ?? 1` until JWT/session auth guards are wired.
* **Request Body (`CreateAssignmentRequestDto`):**
  ```json
  {
    "purpose": "Sensor calibration lab session",
    "location": "Lab B - Electronics",
    "neededByDate": "2026-12-23T09:00:00.000Z",
    "returnDate": "2026-12-30T17:00:00.000Z",
    "items": [
      { "resourceModelId": 1, "requestedQuantity": 2 },
      { "resourceModelId": 7, "requestedQuantity": 50 }
    ]
  }
  ```
* **Validation Rules:**
  * `purpose`, `location`: non-empty strings (trimmed on save).
  * `neededByDate`, `returnDate`: ISO-8601 date strings; `returnDate` must be on or after `neededByDate`.
  * `items`: non-empty array of `{ resourceModelId: int >= 1, requestedQuantity: int >= 1 }`.
  * All `resourceModelId` values must exist in the DB.
* **Response (`201 Created`):** Created `ResourceAssignmentRequest` with `assignmentRequestItems` included.
* **Errors:** `400 Bad Request` (invalid DTO, `returnDate < neededByDate`, or nonexistent `resourceModelId`).

---

### `GET /assignment-requests`
Lists assignment requests ordered by `createdAt DESC`, including each item's `resourceModel` (`resourceModelId`, `name`, `trackingType`).

* **Query Params (`GetAssignmentRequestsQueryDto`):**
  * `userId` (optional, `int >= 1`): filter by requester.
  * `status` (optional, enum `ResourceAssignmentRequestStatus`): `PENDING` | `PARTIALLY_APPROVED` | `APPROVED` | `REFUSED` | `CANCELED`.
* **Response (`200 OK`):** Array of `ResourceAssignmentRequest` objects with nested `assignmentRequestItems`.
* **Errors:** `400 Bad Request` if `userId` is not a positive integer or `status` is not a valid enum value (e.g., `?status=PENDIN`).

---

### `GET /assignment-requests/:id`
Fetches a single assignment request by ID, including `assignmentRequestItems` and full `resourceModel` records.

* **Path Param:** `id` (`ParseIntPipe`).
* **Response (`200 OK`):** Single `ResourceAssignmentRequest` object.
* **Errors:**
  * `400 Bad Request` if `id` is not an integer.
  * `404 Not Found` if no request exists with `ResourceAssignmentRequestId = id`.

---

### `DELETE /assignment-requests/:id`
Deletes an unapproved assignment request and cascades deletion to its `AssignmentRequestItem` rows.

* **Path Param:** `id` (`ParseIntPipe`).
* **Response (`200 OK`):**
  ```json
  { "deleted": true, "ResourceAssignmentRequestId": 1 }
  ```
* **Errors:**
  * `404 Not Found` if request does not exist.
  * `409 Conflict` if `status === APPROVED` (approved requests must be canceled/archived instead of deleted).

---

### `POST /assignment-requests/:id/review`
Atomically approves or refuses one or more items in a request bundle, fulfills stock (`SerialiazedStock` claiming / `BulkStock` decrementing), and recomputes the parent request status inside **one** `prisma.$transaction`.

* **Path Param:** `id` (`ParseIntPipe`).
* **Auth / Reviewer ID:** Currently falls back to `req.user?.userId ?? 1`.
* **Request Body (`ReviewAssignmentRequestDto`):**
  ```json
  {
    "decisions": [
      {
        "assignmentRequestItemId": 3,
        "decision": "APPROVED",
        "serialiazedStockIds": [2, 3]
      },
      {
        "assignmentRequestItemId": 4,
        "decision": "APPROVED",
        "approvedQuantity": 50,
        "bulkDeductions": [
          { "bulkStockId": 1, "quantity": 30 },
          { "bulkStockId": 3, "quantity": 20 }
        ]
      }
    ]
  }
  ```
  * `decision`: `"APPROVED"` | `"REFUSED"`.
  * `serialiazedStockIds` *(optional, required when approving `SERIALIZED` items)*: non-empty array of `serialiazedStockId` integers. Count must equal `item.requestedQuantity`.
  * `approvedQuantity` *(optional, `BULK` items)*: integer `>= 1` and `<= item.requestedQuantity`. Defaults to `item.requestedQuantity` if omitted.
  * `bulkDeductions` *(optional, `BULK` items)*: array of `{ bulkStockId, quantity }`. If provided, sum must equal `approvedQuantity`. If omitted, the backend automatically deducts **FIFO** (`createdAt ASC`) across available `BulkStock` rows for that `resourceModelId`.
  * `refusalReason` *(optional string)*: currently accepted by DTO for UI/audit clarity.
* **Response (`200 OK` / `201 Created`):** Updated `ResourceAssignmentRequest` with `reviewedByUserId`, recomputed `status`, and nested `assignmentRequestItems` + `resourceModel`.

---

## 3. Deep Dive: `AssignmentsService.review()`

Every decision and stock mutation runs inside a single `prisma.$transaction(async (tx) => { ... })`. If **any** check or stock update fails, PostgreSQL rolls back the entire transaction—preventing partial approvals, double-assigned units, or negative bulk stock.

### Execution Steps & Checks
1. **Duplicate decision guard (pre-DB):** Rejects if `dto.decisions` contains the same `assignmentRequestItemId` more than once.
2. **Load request + items + `resourceModel`:** Queries `ResourceAssignmentRequest` with `assignmentRequestItems` and `resourceModel`.
3. **Request state guard:** Rejects if the request is `CANCELED`.
4. **Per-decision ownership & idempotency checks:**
   * Verifies `assignmentRequestItemId` belongs to `:id`.
   * Verifies `item.status === ItemStatus.PENDING` (prevents re-reviewing already `APPROVED` or `REFUSED` items).
5. **Stock fulfillment hook (when `decision === APPROVED`):**
   * **`SERIALIZED`:**
     * Checks `serialiazedStockIds.length === item.requestedQuantity`.
     * Runs atomic conditional `tx.serialiazedStock.updateMany` requiring:
       * `serialiazedStockId IN unitIds`
       * `resourceModelId === item.resourceModelId`
       * `state === IN_SERVICE`
       * `isAssigned === false`
     * Sets `isAssigned: true`. If `claimed.count !== unitIds.length`, rolls back with `409 Conflict`.
   * **`BULK`:**
     * Resolves `qtyToDeduct = decision.approvedQuantity ?? item.requestedQuantity` and verifies `qtyToDeduct <= item.requestedQuantity`.
     * **Explicit `bulkDeductions` mode:** Verifies sum equals `qtyToDeduct`, then runs conditional `updateMany` with `bulkStockId`, `resourceModelId`, and `quantity >= d.quantity` to decrement atomically.
     * **Automatic FIFO mode:** Loads `BulkStock` rows with `quantity > 0` ordered by `createdAt ASC`, and atomically decrements each row with `quantity >= take` until `remaining === 0`. If `remaining > 0`, rolls back with `409 Conflict`.
6. **Item status update:** Updates each reviewed `AssignmentRequestItem.status` to `APPROVED` or `REFUSED`.
7. **Parent `RequestStatus` recomputation:**
   * Any `PENDING` remaining **and** at least one `APPROVED`/`REFUSED` → `PARTIALLY_APPROVED`
   * All `APPROVED` → `APPROVED`
   * All `REFUSED` → `REFUSED`
   * Mix of `APPROVED` and `REFUSED` (no `PENDING`) → `PARTIALLY_APPROVED`
   * Otherwise → `PENDING`
8. **Parent update:** Persists `status` and `reviewedByUserId`.

### Error Contract Table
| HTTP Status | Condition |
| :---: | :--- |
| **`400 Bad Request`** | Duplicate `assignmentRequestItemId` in `decisions`; item ID does not belong to request `:id`; `serialiazedStockIds` count ≠ `requestedQuantity`; `approvedQuantity > requestedQuantity`; `bulkDeductions` sum ≠ `approvedQuantity`; DTO validation failure. |
| **`404 Not Found`** | Assignment request `:id` does not exist. |
| **`409 Conflict`** | Request is `CANCELED`; item was already reviewed (`APPROVED` or `REFUSED`); one or more serialized units are missing, not `IN_SERVICE`, or already `isAssigned: true`; insufficient or concurrently modified `BulkStock`. |
| **`500 Internal Server Error`** | Unexpected database/runtime error (all Prisma updates inside the transaction are rolled back). |

### Edge Cases to Keep in Mind
* **Global item IDs:** `AssignmentRequestItemId` increments globally across all requests. Always read the real IDs from `GET /assignment-requests/:id` or the `POST` response—never assume `[1, 2]`.
* **Exact schema spellings:** Keep `serialiazedStockIds`, `serialiazedStockId`, `SerialiazedStockState`, and `CANCELED` (single `L`) exactly aligned with Prisma.
* **Concurrent double-assignment:** Conditional `updateMany` with `isAssigned: false` and `quantity: { gte: ... }` ensures two simultaneous reviews cannot double-assign a serial unit or oversell bulk stock.
* **Partial bundle reviews:** Reviewing only 1 of 2 items leaves the other item `PENDING` and moves the parent request to `PARTIALLY_APPROVED`. A subsequent review can decide only the remaining `PENDING` item.

---

## 4. Frontend Integration Notes

1. **Requester View (`/my-requests`):**
   * Call `GET /assignment-requests?userId=<currentUserId>` (and optional `&status=...`).
   * Submit new bundles with `POST /assignment-requests`.
   * Disable delete action for `APPROVED` requests; handle `409 Conflict` gracefully.
2. **Manager Review Queue (`/requests`):**
   * Load pending/partial requests via `GET /assignment-requests?status=PENDING` (or all requests and group by status).
   * For `SERIALIZED` items, fetch available units (`state === 'IN_SERVICE' && isAssigned === false`) matching `item.resourceModelId` so the manager picks exactly `requestedQuantity` unit IDs.
   * For `BULK` items, either let the manager pick specific `bulkStockId` kits (`bulkDeductions`) or omit `bulkDeductions` to use backend FIFO deduction.
   * Submit the entire bundle in **one** `POST /assignment-requests/:id/review` request when clicking **Save Decisions**.
3. **Conflict Recovery (`409`):**
   * When `POST /assignment-requests/:id/review` returns `409`, display the server `message`, then refetch both the request (`GET /assignment-requests/:id`) and inventory availability (`GET /items`) so stale UI state is cleared.
4. **Auth Wiring (Upcoming):**
   * Both `POST /assignment-requests` and `POST /assignment-requests/:id/review` currently default to `userId = 1` when `req.user` is absent. Once JWT/RBAC guards are enabled, attach the Bearer token / session cookie and scope `GET /assignment-requests` appropriately for `LAB_MEMBER` vs `ADMIN`.