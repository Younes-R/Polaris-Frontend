import type { ApiRequest } from "./http";
import type {
  CreateResourceEventDto,
  CreateResourceEventResponse,
  ReturnBulkUnitDto,
  ReturnBulkUnitResponse,
  ReturnSerializedUnitDto,
  ReturnSerializedUnitResponse,
} from "./types";

export function createFlow3Client(request: ApiRequest) {
  return {
    returnSerializedUnit(
      requestId: number,
      itemId: number,
      unitId: number,
      body: ReturnSerializedUnitDto = {},
    ) {
      return request<ReturnSerializedUnitResponse>(
        `/assignment-requests/${requestId}/items/${itemId}/units/${unitId}/return`,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    returnBulkUnit(
      requestId: number,
      itemId: number,
      unitId: number,
      body: ReturnBulkUnitDto,
    ) {
      if (
        !Number.isInteger(body.quantityToReturn) ||
        body.quantityToReturn < 1
      ) {
        return Promise.reject(
          new Error("quantityToReturn must be an integer >= 1"),
        );
      }

      return request<ReturnBulkUnitResponse>(
        `/assignment-requests/${requestId}/items/${itemId}/units/${unitId}/return`,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    logResourceEvent(
      serializedStockId: number,
      body: CreateResourceEventDto,
      idempotencyKey: string,
    ) {
      if (!idempotencyKey.trim()) {
        return Promise.reject(
          new Error("Idempotency-Key is required for logResourceEvent"),
        );
      }

      return request<CreateResourceEventResponse>(
        `/items/${serializedStockId}/events`,
        {
          method: "POST",
          body: JSON.stringify(body),
          idempotencyKey,
        },
      );
    },
  };
}

export type Flow3Client = ReturnType<typeof createFlow3Client>;
