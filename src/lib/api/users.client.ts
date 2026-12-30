import type { ApiRequest } from "./http";
import type {
  UpdateProfilePayload,
  UpdateProfileResponse,
  UpdateUserRoleDto,
  UserProfile,
  UserResponse,
} from "./types";

export function createUsersClient(request: ApiRequest) {
  return {
    list() {
      return request<UserResponse[]>("/users", { method: "GET" });
    },

    updateRole(userId: number, payload: UpdateUserRoleDto) {
      return request<UserResponse>(`/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },

    getMyProfile() {
      return request<UserProfile | null>("/users/me", { method: "GET" });
    },

    updateMyProfile(payload: UpdateProfilePayload) {
      return request<UpdateProfileResponse>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },
  };
}

export type UsersClient = ReturnType<typeof createUsersClient>;
