import type {
  CreateResourceWithStockDto,
  ResourceModelResponse,
  ResourceWithStockResponse,
} from "./types";
import type { ApiRequest } from "./http";

export function createResourcesClient(request: ApiRequest) {
  return {
    getResourceById(resourceId: number | string, signal?: AbortSignal) {
      return request<ResourceModelResponse>(`/resources/${resourceId}`, {
        method: "GET",
        signal,
      });
    },

    listWithStock(signal?: AbortSignal) {
      return request<ResourceWithStockResponse[]>("/resources/with-stock", {
        method: "GET",
        signal,
      });
    },

    createWithStock(body: CreateResourceWithStockDto) {
      return request<ResourceModelResponse>("/resources/with-stock", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },
  };
}

export type ResourcesClient = ReturnType<typeof createResourcesClient>;
