import type { ResourceWithStockResponse } from "./types";
import type { ApiRequest } from "./http";

export function createResourcesClient(request: ApiRequest) {
  return {
    listWithStock(signal?: AbortSignal) {
      return request<ResourceWithStockResponse[]>("/resources/with-stock", {
        method: "GET",
        signal,
      });
    },
  };
}

export type ResourcesClient = ReturnType<typeof createResourcesClient>;
