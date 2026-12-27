import type { ApiRequest } from "./http";
import type {
  AssignmentRequestDetailResponse,
  AssignmentRequestDetailWithUnitsResponse,
  AssignmentRequestResponse,
  AssignmentRequestWithUnitsResponse,
  AssignmentRequestStatus,
  CreateAssignmentDto,
  ReviewAssignmentRequestDto,
  SupervisorReviewDecision,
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

      return request<AssignmentRequestWithUnitsResponse[]>(path, {
        method: "GET",
        signal,
      });
    },

    listMine(signal?: AbortSignal) {
      return request<AssignmentRequestWithUnitsResponse[]>(
        "/assignment-requests/me",
        { method: "GET", signal },
      );
    },

    get(requestId: number, signal?: AbortSignal) {
      return request<AssignmentRequestDetailWithUnitsResponse>(
        `/assignment-requests/${requestId}`,
        { method: "GET", signal },
      );
    },

    review(requestId: number, body: ReviewAssignmentRequestDto) {
      return request<AssignmentRequestDetailResponse>(
        `/assignment-requests/${requestId}/review`,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
    },

    supervisorReview(requestId: number, decision: SupervisorReviewDecision) {
      return request<AssignmentRequestDetailResponse>(
        `/assignment-requests/${requestId}/supervisor-review`,
        {
          method: "PATCH",
          body: JSON.stringify({ decision }),
        },
      );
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
