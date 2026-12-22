import { createHttpClient } from "./http";
import { createAssignmentsClient } from "./assignments.client";
import { createResourcesClient } from "./resources.client";

export { ApiError, createHttpClient } from "./http";
export type {
  ApiRequest,
  HttpClientConfig,
  RequestOptions,
} from "./http";
export { createAssignmentsClient } from "./assignments.client";
export type { AssignmentRequestQuery, AssignmentsClient } from "./assignments.client";
export { createResourcesClient } from "./resources.client";
export type { ResourcesClient } from "./resources.client";
export * from "./types";

const request = createHttpClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000",
});

export const apiClient = {
  request,
  resources: createResourcesClient(request),
  assignments: createAssignmentsClient(request),
};
