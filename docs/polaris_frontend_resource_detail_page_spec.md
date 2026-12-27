# Polaris Frontend — `/catalog/[resourceId]` Page Spec

## 1. Context & Token-Saving Rules (READ FIRST)

- **Next.js App Router + `next-intl` (cookie-based, no URL-prefix routing) is already working.** Do **not** move routes under `[locale]/` and do **not** modify `src/app/auth/callback/*`.
- **No repo-wide exploration.** Open **only** these exact files:
  - `src/app/catalog/page.tsx`
  - `src/lib/api/resources.client.ts`, `src/lib/api/types.ts`, `src/lib/api/http.ts`
  - `src/app/role-gate.tsx`
  - `messages/en.json`, `messages/fr.json`
- **Philosophy: "Add, don't modify."** Keep existing `/catalog` list/filtering/request behavior intact; only add a navigation link/card click to `/catalog/[resourceId]` and the new detail page.

---

## 2. Backend Contract (`GET /resources/:id`)

- **Endpoint:** `GET /resources/:id` (where `:id` is `resourceModelId: number`).
- **Expected response:** Single `ResourceModel` record (match the exact return shape from `src/lib/api/resources.client.ts` / backend `resources.service.ts`), including:
  - `resourceModelId: number`
  - `name: string`
  - `description: string`
  - `trackingType: 'SERIALIZED' | 'BULK'`
  - `lowQuantityThreshold: number`
  - `createdAt: string`
  - Optional nested stock arrays if returned by backend: `serialiazedStocks`, `bulkStocks` (use optional chaining and hide stock tables gracefully if absent).

---

## 3. Exact File-by-File Changes

### A. API Client (`src/lib/api/resources.client.ts`)

- Add `getResourceById(resourceId: number | string)` calling **`GET /resources/${resourceId}`** via the existing `http` client.
- Reuse the existing resource type from `src/lib/api/types.ts` (do **not** duplicate interfaces).

### B. New Dynamic Page (`src/app/catalog/[resourceId]/page.tsx`)

- Wrap content with the existing `role-gate.tsx` so `WAITING_ASSIGNMENT` remains blocked while `ADMIN`, `LAB_MEMBER`, and `INTERN` can view the resource.
- Read `resourceId` from Next.js route params and fetch via `getResourceById(resourceId)`.
- Display cleanly using the same styling/cards as `src/app/catalog/page.tsx`:
  - Back link to `/catalog`
  - Resource `name`, `description`
  - Badges/metadata: `trackingType` (`SERIALIZED` / `BULK`), `lowQuantityThreshold`, formatted `createdAt`
  - Stock summary / availability section **if** the API response includes `serialiazedStocks` or `bulkStocks` (e.g., serial number, location, state/quantity)
- States & UX:
  - Loading state while fetching
  - Clean `404` / not-found state (with back-to-catalog button) if `resourceId` is invalid or missing
  - Generic error state with retry or back link for network/server errors

### C. Link from Catalog (`src/app/catalog/page.tsx`)

- Add a minimal "View details" `<Link href={/catalog/${resource.resourceModelId}}>` (or link on the resource title) without changing existing catalog filtering or assignment-request actions.

### D. Internationalization (`messages/en.json` & `messages/fr.json`)

Add matching `en` and `fr` keys under `catalog` (or a new `resourceDetail` namespace):

- `viewDetails`, `backToCatalog`
- `descriptionLabel`, `trackingTypeLabel`, `lowStockThresholdLabel`, `createdAtLabel`
- `stockDetailsTitle`, `serialNumberLabel`, `locationLabel`, `stateLabel`, `quantityLabel`, `noStockAvailable`
- `loadingResource`, `resourceNotFoundTitle`, `resourceNotFoundMessage`, `resourceLoadError`

---

## 4. Verification Checklist

- [x] Clicking a resource in `/catalog` navigates to `/catalog/[resourceId]`.
- [x] `/catalog/[resourceId]` calls `GET /resources/:id` and displays the resource details cleanly.
- [x] Invalid/non-existent IDs show a translated not-found state with a link back to `/catalog`.
- [x] `WAITING_ASSIGNMENT` users remain blocked by `role-gate.tsx`.
- [x] Both `EN` and `FR` display cleanly with no missing translation keys.
