import type { ApiRequest } from "./http";
import type { AcquisitionResponse, CreateAcquisitionDto } from "./types";

export function createAcquisitionsClient(request: ApiRequest) {
  return {
    list(signal?: AbortSignal) {
      return request<AcquisitionResponse[]>("/acquisitions", {
        method: "GET",
        signal,
      });
    },

    get(acquisitionId: number, signal?: AbortSignal) {
      return request<AcquisitionResponse>(`/acquisitions/${acquisitionId}`, {
        method: "GET",
        signal,
      });
    },

    create(body: CreateAcquisitionDto) {
      return request<AcquisitionResponse>("/acquisitions", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },
  };
}

export type AcquisitionsClient = ReturnType<typeof createAcquisitionsClient>;
