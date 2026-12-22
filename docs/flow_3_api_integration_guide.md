# Flow 3 API Integration Guide — Returns & Resource Events

This guide covers the backend contract for returning allocated `AssignmentUnit` records (both `SERIALIZED` and `BULK`) and logging idempotent `ResourceEvent` entries on serialized lab equipment.

---

## 1. Endpoints

### Return an Assignment Unit
`POST /assignment-requests/:requestId/items/:itemId/units/:unitId/return`

* **Path params:**
  * `requestId` (`ResourceAssignmentRequest`)
  * `itemId` (`AssignmentRequestItem`)
  * `unitId` (`AssignmentUnit`) — always use the `unitId` returned by the approval/assignment read model, never a `bulkStockId` or `serialiazedStockId`.
* **Headers:** `Content-Type: application/json` (plus your auth header once guards are enabled).

| Tracking Type | Request Body | Behavior | Response Shape |
| :--- | :--- | :--- | :--- |
| `SERIALIZED` | `{ "state"?: "IN_SERVICE" \| "OUT_OF_SERVICE" \| "IN_MAINTENANCE" }` | Sets `SerialiazedStock.isAssigned = false`, updates `state` (defaults to `IN_SERVICE`), sets `AssignmentUnit.returnedQuantity = 1` and `returnedByDate`. | `{ "unit": AssignmentUnit, "state": SerialiazedStockState }` |
| `BULK` | `{ "quantityToReturn": number }` (integer `>= 1`) | Increments `BulkStock.quantity` on the unit's `bulkStockId`, adds to `returnedQuantity`, sets `returnedByDate` only when `returnedQuantity === allocatedQuantity`. | `{ "unit": AssignmentUnit, "fullyReturned": boolean }` |

**Example — Return a `SERIALIZED` unit:**
```json
{
  "state": "IN_SERVICE"
}
```

**Example — Partial `BULK` return:**
```json
{
  "quantityToReturn": 35
}
```

---

### Log a Resource Event
`POST /items/:id/events`

* **Path params:** `id` (`serialiazedStockId` on `SerialiazedStock`).
* **Headers:**
  * `Content-Type: application/json`
  * `Idempotency-Key: <uuid>` (recommended on all event submissions)
* **Request Body:**

```json
{
  "type": "BREAKDOWN",
  "description": "GPIO header bent during return inspection",
  "nextState": "OUT_OF_SERVICE"
}
```

* **Default state transitions (when `nextState` is omitted):**
  * `BREAKDOWN` → `OUT_OF_SERVICE`
  * `REPAIR` → `IN_SERVICE`
  * Other event types (e.g., `PREVENTIVE_MAINTENANCE`) → preserve current `state` unless overridden via `nextState`.
* **Custody boundary:** Event logging never flips `isAssigned`; loan custody stays governed strictly by approval and return flows.
* **Response:** `{ "event": ResourceEvent, "replayed": boolean }`.

---

## 2. `Idempotency-Key` Rules for the Frontend

1. **Scope per draft submission, not per click:** Generate `crypto.randomUUID()` when the user opens the event form or starts a new draft. Reuse that exact key across network timeouts and manual retries of the same draft.
2. **Rotate only on a new logical event:** Clear/regenerate the UUID after a confirmed submission succeeds, when the user discards the form, or when switching to a different `itemId`.
3. **Never mutate the payload under a reused key:** Keep `type`, `description`, and `nextState` identical on retries; if payload-fingerprint enforcement is added on the backend, reusing a key with a different body will be rejected with `409 Conflict`.
4. **Treat `replayed: true` as success:** Render the returned `event` as committed and clear local retry banners without duplicating rows in UI state.

---

## 3. Error Codes & Handling

| Status | Trigger | Recommended UI Action |
| :--- | :--- | :--- |
| `400 Bad Request` | DTO validation failure, missing `quantityToReturn` on `BULK`, or `unitId` does not belong to `itemId` / `requestId`. | Highlight invalid fields or re-sync assignment rows from the server before retrying. |
| `404 Not Found` | Unknown `unitId` or `serialiazedStockId`. | Refresh the parent request or inventory list; the record may have been removed. |
| `409 Conflict` | Serialized unit already returned, `returnedQuantity + quantityToReturn > allocatedQuantity`, item not `APPROVED`, missing stock FK, or reused `Idempotency-Key` with mismatched payload (once fingerprinting is enabled). | Show the conflict message, block blind retries, and prompt the user to reload current balances/states. |
| `500 Internal Server Error` | Unhandled DB/transaction error (including unguarded `P2002` races if key lookup misses). | Surface a generic retry notice; keep the same `Idempotency-Key` for one recovery retry if appropriate. |