import type { ApiRequest } from "./http";
import type { ItemsResponse, ResourceEvent } from "./types";

export function createItemsClient(request: ApiRequest) {
  return {
    list(signal?: AbortSignal) {
      return request<ItemsResponse>("/items", {
        method: "GET",
        signal,
      });
    },

    listEvents(serializedStockId: number, signal?: AbortSignal) {
      return request<ResourceEvent[]>(
        `/items/${serializedStockId}/events`,
        { method: "GET", signal },
      );
    },
  };
}

export type ItemsClient = ReturnType<typeof createItemsClient>;
