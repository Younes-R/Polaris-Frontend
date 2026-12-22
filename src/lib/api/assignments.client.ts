import type { ApiRequest } from "./http";
import type {
  AssignmentRequestResponse,
  AssignmentRequestStatus,
  CreateAssignmentDto,
} from "./types";

export type AssignmentRequestQuery = {
  userId?: number;
  status?: AssignmentRequestStatus;
};

export function createAssignmentsClient(request: ApiRequest) {
  return {
    create(body: CreateAssignmentDto) {
      return request<AssignmentRequestResponse>("/assignment-requests", {
        method: "POST",
        body: JSON.stringify(body),
      });
    },

    list(
      query: AssignmentRequestQuery = {},
      signal?: AbortSignal,
    ) {
      const searchParams = new URLSearchParams();
      if (query.userId !== undefined) {
        searchParams.set("userId", String(query.userId));
      }
      if (query.status) searchParams.set("status", query.status);
      const queryString = searchParams.toString();
      const path = queryString
        ? `/assignment-requests?${queryString}`
        : "/assignment-requests";

      return request<AssignmentRequestResponse[]>(path, {
        method: "GET",
        signal,
      });
    },

    delete(requestId: number) {
      return request<{ deleted: boolean; ResourceAssignmentRequestId: number }>(
        `/assignment-requests/${requestId}`,
        { method: "DELETE" },
      );
    },

  };
}

export type AssignmentsClient = ReturnType<typeof createAssignmentsClient>;
