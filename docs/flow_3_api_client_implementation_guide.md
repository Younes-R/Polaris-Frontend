# Flow 3 TypeScript API Client — Implementation Guide

**Purpose:** Step-by-step instructions for implementing a typed, centralized frontend API client for **Flow 3 (Unit Returns & Idempotent Resource Events)** along with a React hook to manage per-draft `Idempotency-Key` UUIDs.

**Companion Reference:** `flow_3_api_integration_guide.md`

---

## 1. Recommended File Structure

Place the client inside your existing API/services folder (adjust paths to match the repository convention):

```text
src/
  lib/
    api/
      http.ts          # Shared fetch wrapper, auth header injection, ApiError class
      flow3.types.ts   # Request/response TypeScript types matching backend DTOs
      flow3.client.ts  # Typed Flow 3 endpoint methods
  hooks/
    useResourceEventDraft.ts  # Per-draft Idempotency-Key lifecycle hook
```

> **Agent Rule:** Do not scatter raw `fetch()` calls, endpoint URL strings, or `Idempotency-Key` headers inside UI components. Always route requests through `flow3.client.ts`.

---

## 2. Step 1 — Define Types (`src/lib/api/flow3.types.ts`)

Create strict types matching the NestJS backend DTOs and responses:

```ts
export type SerializedStockState =
  | 'IN_SERVICE'
  | 'OUT_OF_SERVICE'
  | 'IN_MAINTENANCE';

export type ResourceEventType =
  | 'BREAKDOWN'
  | 'REPAIR'
  | 'PREVENTIVE_MAINTENANCE';

export interface AssignmentUnit {
  unitId: number;
  assignmentReqItemId: number;
  serializedStockId: number | null;
  bulkStockId: number | null;
  allocatedQuantity: number;
  returnedQuantity: number;
  returnedByDate: string | null;
}

export interface ResourceEvent {
  eventId?: number;
  type: ResourceEventType;
  description: string;
  idempotencyKey?: string | null;
  serializedStockId: number;
  userId?: number;
  createdAt?: string;
}

// Request DTOs
export interface ReturnSerializedUnitDto {
  state?: SerializedStockState;
}

export interface ReturnBulkUnitDto {
  quantityToReturn: number; // integer >= 1
}

export interface CreateResourceEventDto {
  type: ResourceEventType;
  description: string;
  nextState?: SerializedStockState;
}

// Responses
export interface ReturnSerializedUnitResponse {
  unit: AssignmentUnit;
  state: SerializedStockState;
}

export interface ReturnBulkUnitResponse {
  unit: AssignmentUnit;
  fullyReturned: boolean;
}

export interface CreateResourceEventResponse {
  event: ResourceEvent;
  replayed: boolean;
}
```

---

## 3. Step 2 — Shared HTTP Wrapper & `ApiError` (`src/lib/api/http.ts`)

Centralize JSON parsing, `Authorization` headers, `Idempotency-Key` injection, and typed error handling:

```ts
export class ApiError extends Error {
  public readonly status: number;
  public readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }

  get isValidationError(): boolean {
    return this.status === 400;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }
}

export interface HttpClientConfig {
  baseUrl: string;
  getToken?: () => string | null;
}

export interface RequestOptions extends RequestInit {
  idempotencyKey?: string;
}

export function createHttpClient(config: HttpClientConfig) {
  const normalizedBaseUrl = config.baseUrl.replace(/\/+$/, '');

  return async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const { idempotencyKey, headers: customHeaders, ...rest } = options;
    const headers = new Headers(customHeaders);

    if (!headers.has('Content-Type') && rest.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }

    const token = config.getToken?.();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    if (idempotencyKey) {
      headers.set('Idempotency-Key', idempotencyKey);
    }

    const response = await fetch(`${normalizedBaseUrl}${path}`, {
      ...rest,
      headers,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const serverMessage =
        typeof data === 'object' && data !== null && 'message' in data
          ? Array.isArray((data as { message: unknown }).message)
            ? (data as { message: string[] }).message.join(', ')
            : String((data as { message: unknown }).message)
          : undefined;

      throw new ApiError(response.status, data, serverMessage);
    }

    return data as T;
  };
}
```

---

## 4. Step 3 — Flow 3 Endpoint Client (`src/lib/api/flow3.client.ts`)

Expose one typed method per Flow 3 endpoint. Never accept `bulkStockId` or `serializedStockId` as the `unitId` parameter.

```ts
import { createHttpClient, type HttpClientConfig } from './http';
import type {
  CreateResourceEventDto,
  CreateResourceEventResponse,
  ReturnBulkUnitDto,
  ReturnBulkUnitResponse,
  ReturnSerializedUnitDto,
  ReturnSerializedUnitResponse,
} from './flow3.types';

export function createFlow3Client(config: HttpClientConfig) {
  const request = createHttpClient(config);

  return {
    /**
     * Return a single SERIALIZED AssignmentUnit.
     * Flips SerialiazedStock.isAssigned = false and updates state.
     */
    returnSerializedUnit(
      requestId: number,
      itemId: number,
      unitId: number,
      body: ReturnSerializedUnitDto = {},
    ): Promise<ReturnSerializedUnitResponse> {
      return request<ReturnSerializedUnitResponse>(
        `/assignment-requests/${requestId}/items/${itemId}/units/${unitId}/return`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      );
    },

    /**
     * Return part or all of a BULK AssignmentUnit.
     * Increments BulkStock.quantity; sets returnedByDate when fullyReturned === true.
     */
    returnBulkUnit(
      requestId: number,
      itemId: number,
      unitId: number,
      body: ReturnBulkUnitDto,
    ): Promise<ReturnBulkUnitResponse> {
      if (!Number.isInteger(body.quantityToReturn) || body.quantityToReturn < 1) {
        return Promise.reject(
          new Error('quantityToReturn must be an integer >= 1'),
        );
      }

      return request<ReturnBulkUnitResponse>(
        `/assignment-requests/${requestId}/items/${itemId}/units/${unitId}/return`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      );
    },

    /**
     * Log a BREAKDOWN / REPAIR / PREVENTIVE_MAINTENANCE event on a serialized item.
     * Automatically transitions state unless dto.nextState is explicitly provided.
     * Does NOT modify isAssigned.
     */
    logResourceEvent(
      serializedStockId: number,
      body: CreateResourceEventDto,
      idempotencyKey: string,
    ): Promise<CreateResourceEventResponse> {
      if (!idempotencyKey.trim()) {
        return Promise.reject(
          new Error('Idempotency-Key is required for logResourceEvent'),
        );
      }

      return request<CreateResourceEventResponse>(
        `/items/${serializedStockId}/events`,
        {
          method: 'POST',
          body: JSON.stringify(body),
          idempotencyKey,
        },
      );
    },
  };
}

export type Flow3Client = ReturnType<typeof createFlow3Client>;
```

---

## 5. Step 4 — Per-Draft `Idempotency-Key` Hook (`src/hooks/useResourceEventDraft.ts`)

Use this hook in any event modal or form to guarantee:
1. One UUID is generated per draft submission (not per button click).
2. Retries after network drops reuse the exact same UUID.
3. The UUID rotates **only** when starting a new event, discarding the draft, or switching `serializedStockId`.
4. `replayed: true` is treated as a successful commit.

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Flow3Client } from '../lib/api/flow3.client';
import type {
  CreateResourceEventDto,
  CreateResourceEventResponse,
} from '../lib/api/flow3.types';

function generateKey(): string {
  return crypto.randomUUID();
}

export function useResourceEventDraft(
  client: Flow3Client,
  serializedStockId: number,
) {
  const idempotencyKeyRef = useRef<string>(generateKey());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Rotate key when switching to a different serialized item.
  useEffect(() => {
    idempotencyKeyRef.current = generateKey();
    setError(null);
  }, [serializedStockId]);

  const resetDraft = useCallback(() => {
    idempotencyKeyRef.current = generateKey();
    setError(null);
  }, []);

  const submitEvent = useCallback(
    async (
      dto: CreateResourceEventDto,
    ): Promise<CreateResourceEventResponse> => {
      setIsSubmitting(true);
      setError(null);

      try {
        const result = await client.logResourceEvent(
          serializedStockId,
          dto,
          idempotencyKeyRef.current,
        );
        // Rotate only after a confirmed commit (including replayed: true).
        idempotencyKeyRef.current = generateKey();
        return result;
      } catch (err) {
        // Keep the same key so manual/automatic retries are safe.
        setError(err);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [client, serializedStockId],
  );

  return {
    submitEvent,
    resetDraft,
    isSubmitting,
    error,
  };
}
```

---

## 6. Agent Implementation Checklist

- [ ] Inspect the existing frontend config (e.g., `VITE_API_URL` / `NEXT_PUBLIC_API_URL`) and pass it to `createFlow3Client`.
- [ ] Wire `getToken` to the existing auth store/context if auth guards are enabled.
- [ ] Use `ApiError` status helpers in UI handlers:
  - `400` → show validation feedback or re-fetch assignment rows.
  - `404` → refresh parent request/inventory list.
  - `409` → display conflict message, stop blind retries, prompt user to refresh state.
- [ ] Ensure `returnBulkUnit` validates integer `quantityToReturn >= 1` before calling the server.
- [ ] Confirm `useResourceEventDraft` is used so `Idempotency-Key` is **never** regenerated inside an `onClick` handler.
- [ ] Treat `result.replayed === true` identically to a fresh creation in UI state (do not append duplicate event rows).