import { createHttpClient } from "./http";
import { createAcquisitionsClient } from "./acquisitions.client";
import { createAuthClient } from "./auth.client";
import { createAssignmentsClient } from "./assignments.client";
import { createFlow3Client } from "./flow3.client";
import { createItemsClient } from "./items.client";
import { createResourcesClient } from "./resources.client";
import { createUsersClient } from "./users.client";

export { ApiError, createHttpClient } from "./http";
export { createAuthClient } from "./auth.client";
export type {
  AuthClient,
  GoogleExchangeDto,
  GoogleExchangeResponse,
  LoginDto,
  RegisterPayload,
} from "./auth.client";
export type {
  ApiRequest,
  HttpClientConfig,
  RequestOptions,
} from "./http";
export { createAcquisitionsClient } from "./acquisitions.client";
export type { AcquisitionsClient } from "./acquisitions.client";
export { createAssignmentsClient } from "./assignments.client";
export type { AssignmentRequestQuery, AssignmentsClient } from "./assignments.client";
export { createFlow3Client } from "./flow3.client";
export type { Flow3Client } from "./flow3.client";
export { createItemsClient } from "./items.client";
export type { ItemsClient } from "./items.client";
export { createResourcesClient } from "./resources.client";
export type { ResourcesClient } from "./resources.client";
export { createUsersClient } from "./users.client";
export type { UsersClient } from "./users.client";
export * from "./types";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const API_BASE_URL =
  configuredApiUrl && configuredApiUrl !== "undefined"
    ? configuredApiUrl.replace(/\/+$/, "")
    : "http://localhost:3000";

const request = createHttpClient({ baseUrl: API_BASE_URL });

export const apiClient = {
  request,
  auth: createAuthClient(request),
  acquisitions: createAcquisitionsClient(request),
  resources: createResourcesClient(request),
  assignments: createAssignmentsClient(request),
  flow3: createFlow3Client(request),
  items: createItemsClient(request),
  users: createUsersClient(request),
};
