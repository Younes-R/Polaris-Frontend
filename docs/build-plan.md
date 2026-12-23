# Polaris Lab Inventory — Build Plan & Agent Context

## 1. App Overview & Purpose

Polaris is a web platform for managing a university lab's equipment and materials (such as PCs, Arduino boards, sensors, jumper wires, and resistor kits).

Users (students, researchers, and lab staff) can browse available lab resources, submit requests for materials/equipment, and track statuses, while lab staff manage requests, assignments, stock quantities, and equipment events. The immediate goal is to build a working, testable vertical slice step by step rather than over-engineering everything upfront.

---

## 2. Tech Stack & Working Conventions

- **Repository Setup:** Two separate repositories—one for the **Next.js** frontend and one for the **NestJS** backend (we are now on the repo of the frontend, our focus is to build the frontend first).
- **Backend Stack:** NestJS + Prisma ORM + PostgreSQL (auth, RBAC, full business rules, and atomic transactions are added once the core flows and API wiring are in place).
- **Frontend Stack:** Next.js App Router + Shadcn/ui with **default/standard styles** (no custom CSS theme or design polish until core flows work end-to-end).
- **Data Fetching & Mutations:**
  - Use Server Components for initial page reads where appropriate.
  - Use Server Actions only when a server-side mutation wrapper fits cleanly.
  - Use TanStack Query when client-side caching, refetching, filtering, or interactive UI state updates make more sense.
  - If we ever need any client state management, use zustand library/ or simple react context if appropriate
- **Incremental Mock-First Workflow:**
  - Build one route/page at a time using realistic **mock data objects** shaped to match upcoming API contracts.
- **Agent Rules:**
  - Focus on the single flow or section requested in the current task.
  - Do not invent unrequested features or alter unrelated routes.
  - Update the **Progress & Change Log** section when completing tasks or changing decisions.

---

## 3. Core Domain Model Notes (v2)

you can check `docs/Polaris-Relational Model v2.drawio.xml` for the full relational model

- **`ResourceModel` (`resourceModelId`):** Catalog/specification of an equipment or material type (e.g., _Arduino Uno R3_, _1500-pc Resistor Kit_). Key attributes include `name`, `description`, `image`, `trackingType` (`serialized` | `bulk`), `lowQuantityThreshold`, and `createdAt`.
- **`SerializedStock` (`serializedStockId`):** Individual physical units tracked separately (e.g., PCs, Arduino boards), including a manual serial number/tag (not used as a primary key due to potential human entry duplicates), `location`, `state` (`out of service` | `in maintenance` | `in service`), `resourceModelId`, and `createdAt`.
- **`BulkStock` (`bulkStoreId`):** Aggregate piece-level stock for multi-piece/consumable items (counted in **individual pieces**, e.g., buying 2 kits of 1,500 resistors = `3000` pieces), with `location`, `quantity`, `resourceModelId`, `createdAt`, and optional serial tag note.
- **`ResourceAssignmentRequest` (`resAssignmentReqId`):** Header for a multi-item bundle request submitted by a user (`userId`, `status`, `purpose/notes`, `location`, `neededByDate`, `returnDate`, `reviewedByUserId`, `createdAt`).
- **`AssignmentRequestItem` (`assignmentReqItemId`):** Individual line item inside a request bundle (`resAssignmentReqId`, `resourceModelId`, `requestedQuantity`, `itemStatus`).
- _Note:_ `Acquisition` is intentionally deferred for deeper refinement later.

---

## 4. User Flows

### Flow 1: User Submits a Multi-Item Request Bundle (Current Priority)

**Goal:** Allow a user to browse lab resources, collect multiple items (both `serialized` and `bulk`) into a single request bundle, submit it once, and view it in their requests list.

**Routes Involved:**

- `/catalog` — Browse `ResourceModel` items and open the Request Bundle drawer (`Sheet`).
- `/my-requests` — View submitted `ResourceAssignmentRequest` items and their `AssignmentRequestItem` line items.

**Mock Data Shapes (Frontend):**

- `ResourceModelMock`: `{ id: string; name: string; description: string; image?: string; trackingType: 'serialized' | 'bulk'; lowQuantityThreshold?: number; availableCount: number }`
- `DraftBundleItem`: `{ resourceModelId: string; name: string; trackingType: 'serialized' | 'bulk'; requestedQuantity: number }`
- `AssignmentRequestItemMock`: `{ id: string; resourceModelId: string; resourceModelName: string; trackingType: 'serialized' | 'bulk'; requestedQuantity: number; itemStatus: 'pending' | 'approved' | 'refused' }`
- `AssignmentRequestMock`: `{ id: string; userId: string; status: 'pending' | 'partially_approved' | 'approved' | 'refused' | 'cancelled'; purpose: string; location?: string; neededByDate?: string; returnDate?: string; createdAt: string; items: AssignmentRequestItemMock[] }`

**Step-by-Step User Flow:**

1. User opens `/catalog` and sees mock `ResourceModel` entries with `trackingType` (`serialized` or `bulk`) and availability info, plus a top-bar button showing the current bundle item count (`Bundle (0)`).
2. User filters/searches items and clicks **Add to Bundle** on one or more items:
   - For `serialized` items, user chooses unit count (default `1`) with a note that specific serial units are assigned upon approval.
   - For `bulk` items, user enters/selects piece quantity with a note that pieces are counted individually.
   - Adding an item already in the draft bundle increments `requestedQuantity` instead of creating a duplicate row.
3. User opens the bundle drawer (`Sheet`) to review all queued `DraftBundleItem` entries, adjust quantities, remove items, or clear the bundle.
4. User fills in `purpose` (required) and optional `neededByDate` / `returnDate` / `location`, then clicks **Submit Request**.
5. Mock submission creates a new `AssignmentRequestMock` with `status: 'pending'` and `itemStatus: 'pending'` on each item, clears the draft bundle, and navigates to `/my-requests` (or shows confirmation with a link to `/my-requests`).
6. On `/my-requests`, the user sees the newly created request at the top along with its line items and quantities.

### Flow 2: Lab Manager Reviews, Approves/Refuses & Fulfills a Request Bundle

**Goal:** Allow lab staff to inspect submitted request bundles, make per-item decisions (`approved` | `refused`), select specific serialized units or piece quantities for fulfillment, and update request + mock stock states across the app.

**Routes Involved:**

- `/requests` — Queue of incoming `ResourceAssignmentRequest` bundles (master-detail split or list + slide-over detail panel) with per-item review and fulfillment controls.
- `/inventory` — Read/overview page of `ResourceModel` entries showing individual `SerializedStock` units and `BulkStock` piece quantities so staff can verify stock changes.

**Mock Data Shapes (Frontend):**

- `SerializedUnitMock`: `{ id: string; resourceModelId: string; serialNumber: string; location: string; state: 'in_service' | 'in_maintenance' | 'out_of_service'; isAssigned: boolean }`
- `BulkStockMock`: `{ id: string; resourceModelId: string; location: string; quantity: number; lowQuantityThreshold?: number }`
- `ManagerRequestItemMock`: extends `AssignmentRequestItemMock` with `{ approvedQuantity?: number; assignedUnitIds?: string[]; refusalReason?: string }`
- `ManagerAssignmentRequestMock`: extends `AssignmentRequestMock` with `{ requesterName: string; requesterEmail: string; reviewedByUserId?: string; items: ManagerRequestItemMock[] }`

**Step-by-Step User Flow:**

1. **Open `/requests` & Filter Queue:**
   - Lab manager sees a table/list of incoming `ResourceAssignmentRequest` bundles showing requester name, `purpose`, `neededByDate`, `returnDate`, item count, and overall status badge (`pending`, `partially_approved`, `approved`, `refused`, `cancelled`).
   - Filter controls allow filtering by status (defaulting to `pending` or `all`) and searching by requester or purpose.
   - Clicking a request row opens its bundle detail panel/drawer showing full request metadata (`purpose`, `location`, `neededByDate`, `returnDate`, requester contact) and every `AssignmentRequestItem` row.
2. **Review & Fulfill Each Line Item Individually:**
   - **If `trackingType === 'serialized'` (e.g., 1× _Arduino Uno R3_):**
     - Manager selects **Approve** or **Refuse** for that line item.
     - When **Approve** is chosen, a unit selector displays matching `SerializedStock` units where `state === 'in_service'` and `!isAssigned`, formatted with serial tag and location (e.g., `SN-ARD-012 · Lab B / Cabinet 2`).
     - Manager picks the required number of available units (preventing approving more units than currently available).
     - When **Refuse** is chosen, an optional `refusalReason` input is shown.
   - **If `trackingType === 'bulk'` (e.g., 100 pcs _1/4W Resistors_):**
     - Manager selects **Approve** or **Refuse** for that line item.
     - When **Approve** is chosen, manager confirms or adjusts `approvedQuantity` (up to `requestedQuantity` and available `BulkStock.quantity`).
     - UI displays current available pieces in mock `BulkStock`, blocks/warns if `approvedQuantity` exceeds available pieces, and displays an inline low-stock warning if the remaining quantity drops below `lowQuantityThreshold`.
     - When **Refuse** is chosen, an optional `refusalReason` input is shown.
3. **Apply / Save Decisions on the Bundle:**
   - Manager clicks **Save Decisions** (enabled once at least one decision is valid and all `approved` serialized items have required units selected).
   - Mock store updates:
     - Each decided `AssignmentRequestItem` updates its `itemStatus` (`approved` or `refused`), `approvedQuantity` / `assignedUnitIds`, or `refusalReason`.
     - Parent `ResourceAssignmentRequest.status` automatically recalculates:
       - All items `approved` → `approved`
       - All items `refused` → `refused`
       - Mix of `approved` and `refused` (or mix with `pending`) → `partially_approved`
       - All items still `pending` → `pending`
     - For `approved` serialized items: selected `SerializedStock` units have `isAssigned` set to `true` so they cannot be double-assigned to another request.
     - For `approved` bulk items: `BulkStock.quantity` is decremented by `approvedQuantity`.
4. **Verify State Across Routes:**
   - `/requests` immediately reflects the updated bundle status badge and per-item fulfillment details.
   - `/inventory` shows updated unit availability (`Assigned` vs `Available`) and updated bulk piece counts (with low-stock badge if triggered).
   - `/my-requests` (sharing the same mock store) reflects the updated request and per-item statuses for the requester.

**Edge Cases to Handle in Mock UI:**

- **Mixed bundle outcomes:** Approving 2 items and refusing 1 sets the bundle status to `partially_approved`.
- **Insufficient stock:** If 0 `in_service` unassigned units exist for a serialized item (or 0 bulk pieces), disable approval for that item and clearly indicate out-of-stock status.
- **Finalized or cancelled requests:** Render finalized (`approved`, `refused`) or `cancelled` requests in read-only mode showing assigned serial numbers, approved quantities, or refusal reasons.

### Flow 3: Returning Borrowed Equipment & Logging Maintenance/Breakdown Events

**Goal:** Allow lab staff to record the return of assigned `SerializedStock` units, update unit availability/state (`in_service` | `in_maintenance` | `out_of_service`), and log `ResourceEvent` records (`breakdown` | `repair` | `preventive_maintenance`).

**Routes Involved:**

- `/inventory` (with an **Active Loans / Returns** view or tab + unit event history) — Process returns of assigned serialized units and inspect unit states and event logs.
- Optional `/events` view or modal/drawer — View all logged `ResourceEvent` records and log standalone breakdown, repair, or preventive maintenance events.

**Mock Data Shapes (Frontend):**

- `ResourceEventMock`: `{ id: string; serializedStockId: string; serialNumber: string; resourceModelId: string; resourceModelName: string; type: 'breakdown' | 'repair' | 'preventive_maintenance'; description?: string; loggedByUserId: string; loggedByName?: string; createdAt: string }`

**Step-by-Step User Flow:**

1. **Locate Assigned Units:**
   - Staff opens the returns/active loans view and sees `SerializedStock` units currently marked as assigned (`isAssigned === true`), showing serial number, resource model, location, and associated request/borrower details.
2. **Process Return Per Unit:**
   - Staff selects **Return** on a unit (or batch of units from a request).
   - If returned in working order: sets `isAssigned = false` and `state = 'in_service'` so the unit can be assigned again in Flow 2.
   - If a breakdown, repair, or maintenance event occurred during use: sets `isAssigned = false`, creates a `ResourceEventMock` with `type` (`breakdown` | `repair` | `preventive_maintenance`), optional `description`, and `createdAt`, and updates `state` (`in_maintenance` or `out_of_service` as appropriate).
3. **Log Standalone Equipment Event:**
   - Staff can also trigger **Log Event** directly on a `SerializedStock` item from `/inventory` to record `breakdown`, `repair`, or `preventive_maintenance` and update its `state`.
4. **Verify State Across Views:**
   - `/inventory` reflects updated unit assignment status, unit `state`, and recorded events.
   - Request/loan views reflect that returned units are back in the lab.

**Edge Cases to Handle in Mock UI:**

- **Broken/damaged unit returned:** Must clear `isAssigned` (`false`) so the borrower isn't still holding it, while keeping it out of available fulfillment (`in_maintenance` or `out_of_service`) until fixed/cleared.
- **Event with empty description:** Allow `description` to be optional (matching `description?` in the v2 model) without blocking submission.

### Flow 4: Registering Resource Acquisitions & Restocking Inventory

**Goal:** Allow lab staff to record incoming acquisitions (`Acquisition`) for either an existing or newly created `ResourceModel`, with a multi-step flow that adapts to `serialized` units vs. `bulk` kits/boxes.

**Routes Involved:**

- `/acquisitions` — View recorded acquisitions and launch the multi-step **Register New Acquisition** modal/drawer.
- `/inventory` — Verify newly added `ResourceModel` entries, `SerializedStock` units, and `BulkStock` piece counts/locations.

**Mock Data Shapes (Frontend):**

- `NewResourceModelInput`: `{ name: string; description?: string; image?: string; trackingType: 'serialized' | 'bulk'; lowQuantityThreshold?: number }`
- `SerializedAcquisitionRowInput`: `{ serialNumber: string; location?: string }` (falls back to the acquisition's `defaultLocation` when `location` is omitted)
- `BulkKitRowInput`: `{ serialNumber?: string; numberOfPieces: number }` (each row represents one kit/box; total bulk pieces added = sum of `numberOfPieces`)
- `AcquisitionFormState`: `{ modelMode: 'existing' | 'new'; resourceModelId?: string; newModel?: NewResourceModelInput; supplier: string; acquisitionDate: string; defaultLocation: string; quantity: number; serializedRows: SerializedAcquisitionRowInput[]; bulkKitRows: BulkKitRowInput[] }`
- `AcquisitionMock`: `{ id: string; resourceModelId: string; resourceModelName: string; trackingType: 'serialized' | 'bulk'; supplier: string; acquisitionDate: string; defaultLocation: string; quantity: number; totalPiecesAdded?: number; createdAt: string }`

**Step-by-Step User Flow:**

1. **Start Acquisition:**
   - User opens `/acquisitions` and clicks **Register New Acquisition** to open a 3-step form/modal.
2. **Step 1 — Choose Model Source:**
   - User selects whether the acquisition is for an **Existing Resource Model** or a **New Resource Model**.
3. **Step 2 — Select or Create `ResourceModel`:**
   - _Existing:_ User selects a `ResourceModel` from a list/dropdown, establishing its `trackingType` (`serialized` | `bulk`).
   - _New:_ User fills out the new `ResourceModel` details (including `trackingType` and `lowQuantityThreshold`), creating the model and passing its `trackingType` to Step 3.
4. **Step 3 — Enter Acquisition Info & Auto-Generate Item Rows:**
   - User enters `supplier`, acquisition date, default `location`, and `quantity` (number of units for `serialized`, or number of kits/boxes for `bulk`).
   - **How `quantity` maps to rows:** When `trackingType === 'serialized'`, `quantity` is the number of individual units (e.g., `5` → `serializedRows` has length `5`). When `trackingType === 'bulk'`, `quantity` is the number of kits/boxes (e.g., `2` → `bulkKitRows` has length `2`), where each row has its own `numberOfPieces` (e.g., `1500` and `1500`) and optional `serialNumber`.
   - Changing `quantity` auto-generates that number of rows while preserving already-entered values where possible:
     - **If `serialized`:** Each row requires a `serialNumber` (and inherits `defaultLocation`, with optional override).
     - **If `bulk` (kit/box model):** Each row represents one kit/box and asks for a `serialNumber` (optional, non-PK) and `numberOfPieces`.
5. **Save & Update Mock State:**
   - User validates inputs (non-empty serials for serialized units, positive piece counts for bulk kits, gentle warning on duplicate serial tags) and clicks **Save**.
   - Creates the `Acquisition` record and updates mock `SerializedStock` units or `BulkStock` piece totals (visible on `/acquisitions` and `/inventory`).

**Deferred / Future Enhancements:**

- **Bulk / Paste Serial Helper:** Allow pasting comma- or newline-separated serial numbers to auto-populate serialized rows instead of typing each one manually.

### Supplementary Flow (Flow 5?): Add New Resource & Initial On-Hand Stock (`/inventory`)

**Goal:** Allow lab staff to register a new `ResourceModel` directly from `/inventory`, with an optional step to onboard existing physical stock already in the lab without creating a fake `Acquisition` record.

**UI & Shared Component Note:**

- Add a primary **Add New Resource** button in the `/inventory` page header.
- Reuse a shared batch-row input component (`StockItemsBatchInput`) across both `/inventory` (initial stock onboarding) and `/acquisitions` (new purchases) so `serialized` unit rows and `bulk` kit/box rows behave identically.

**Step-by-Step User Flow:**

1. Staff clicks **Add New Resource** on `/inventory` to open a 2-step modal/drawer.
2. **Step 1 — Resource Model Details:** Fill out `name`, `description`, `image` (optional), `trackingType` (`serialized` | `bulk`), and `lowQuantityThreshold` (optional).
3. **Step 2 — Initial On-Hand Stock (Optional):**
   - Toggle **"Add existing on-hand stock now?"** (defaults to off / `0` initial stock).
   - When enabled, staff enters `defaultLocation` and `quantity`, auto-generating rows via the shared `serialized` (`serialNumber`, optional `location`) or `bulk` kit/box (`serialNumber?`, `numberOfPieces`) row inputs.
4. **Save:** Creates the `ResourceModel` and (if initial stock was provided) creates the corresponding `SerializedStock` or `BulkStock` records directly—without creating an `Acquisition` entry.

---

## 5. Progress & Change Log

### Completed

- [x] Built and backend-integrated Flow 1 (`/catalog`, bundle drawer, and `/my-requests`) with live catalog and request APIs, persisted client-side bundle drafts, filtering, quantity management, submission, and request history.
- [x] Built and backend-integrated Flow 2 (`/requests` and `/inventory`) with live request review, serialized/bulk fulfillment, stock refreshes, and read-only finalized requests.
- [x] Built and backend-integrated Flow 3 (`/inventory` active loans/returns and event history) with AssignmentUnit returns, serialized/bulk return handling, and idempotent resource events/history.
- [x] Built and backend-integrated Flow 4 (`/acquisitions` and `/inventory`) with live acquisition history and atomic acquisition/restocking submission for existing or new models.
- [x] Built and backend-integrated the Supplementary Flow (`/inventory` new-resource onboarding) with optional atomic initial-stock creation and shared batch-row input.

### In Progress

- [ ] No active flow implementation items.

### Deferred / Open Questions

-

### Decisions & Changes Log

- Resolved Flow 2 review feedback: catalog additions show confirmation and reset the quantity input; short fulfillment sets the request to `partially_approved`; `/my-requests` shows status only at the bundle level.
- Flow 3 event states: breakdown sets a unit to `out_of_service`, preventive maintenance sets it to `in_maintenance`, and repair or a working-order return sets it to `in_service`.
- Completed manual verification of backend integration Phases 1–5, including event idempotency replay handling.

# 6. Reviews

## Flow 2

After testing the UI, I noticed some bugs:

1.  [FIXED]issue:
    in `/catalog`, when a user clicks on `Add to bundle` for a resource, there is no visual feedback that tells them the action did go through (a msg saying added to the bundle and then the quantity field set to 1 or 0 again). because of that, I clicked on the button several times because I thought it did not work, only to discover later that it worked and I orderd the same quantity several times
    fix: adding a visual feedback so that the user knows the action of the button did go through
2.  [FIXED]issue:
    in `/my-reuqests` and `requests`, a `partially pproved` state is defined as a state where we refuse the assignment of at least one resource from the reuqest bundle totally. but we should also include the scenario where we assign a smaller number then the requested from a resource. E.g, the request of ID "REQ-2026-685071", where the user asked for 2 units of Raspberry Pi 4, but we assigned one only (either because it is unavailable or because we intentionally did not want to give them 2 units), this case should be classified as partially approved, not approved
    fix: the partially approved case should also include when we assign a less than requested number from a resource in a bundle
3.  [FIXED] issue: in `my-requests`, a partially approved requests has a state of "partially approved" in the header of its card, but the individual items that are partially approved show a state of "approved", instead of "partially approved"
    fix: do not show the state of individual items at all. showing that the entire request bundle is partially approved is enough

## Supplementary Flow

I found a bug in the UI:

1. [FIXED] issue: the multi-step modal on `/inventory` does not work: I can only do step 1, and when I click on 'continue', the modal does not move to step 2, it instead directly creates the new resourceModel (so without adding any physical stock)
   fix: removed form submission from the step transition and guarded resource creation so it can only run on step 2.
