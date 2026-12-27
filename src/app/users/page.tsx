"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { apiClient, type UserRole, type UserResponse } from "@/lib/api";
import { useAuth } from "../auth-provider";

type UserDraft = {
  role: UserRole;
  supervisorId: string;
};

export default function UsersPage() {
  const { role, status } = useAuth();
  const t = useTranslations("users");
  const tRoles = useTranslations("roles");
  const tRef = useRef(t);
  const [users, setUsers] = useState<UserResponse[]>([]);
  const [drafts, setDrafts] = useState<Record<number, UserDraft>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  async function loadUsers(signal?: AbortSignal) {
    try {
      setLoading(true);
      setError("");
      const loaded = await apiClient.users.list();
      if (signal?.aborted) return;
      setUsers(loaded);
      setDrafts(
        Object.fromEntries(
          loaded.map((user) => [
            user.userId,
            {
              role: user.role,
              supervisorId:
                user.supervisorId === null || user.supervisorId === undefined
                  ? ""
                  : String(user.supervisorId),
            },
          ]),
        ),
      );
    } catch (loadError) {
      if (!signal?.aborted) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : tRef.current("loadError"),
        );
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    const controller = new AbortController();
    apiClient.users
      .list()
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setUsers(loaded);
        setDrafts(
          Object.fromEntries(
            loaded.map((user) => [
              user.userId,
              {
                role: user.role,
                supervisorId:
                  user.supervisorId === null || user.supervisorId === undefined
                    ? ""
                    : String(user.supervisorId),
              },
            ]),
          ),
        );
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : tRef.current("loadError"),
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, [role, status]);

  function updateDraft(userId: number, patch: Partial<UserDraft>) {
    setDrafts((current) => ({
      ...current,
      [userId]: { ...current[userId], ...patch },
    }));
  }

  async function saveUser(userId: number) {
    const draft = drafts[userId];
    if (!draft) return;
    if (draft.role === "INTERN" && !draft.supervisorId) {
      setError(t("supervisorRequired"));
      return;
    }

    setSavingId(userId);
    setError("");
    try {
      await apiClient.users.updateRole(userId, {
        role: draft.role,
        supervisorId:
          draft.role === "INTERN" ? Number(draft.supervisorId) : null,
      });
      await loadUsers();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("saveError"),
      );
    } finally {
      setSavingId(null);
    }
  }

  const supervisors = users.filter((user) => user.role === "LAB_MEMBER");

  return (
    <div className="acquisitions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <div className="empty-state"><h2>{t("loading")}</h2></div>
      ) : (
        <div className="acquisition-list">
          {users.map((user) => {
            const draft = drafts[user.userId];
            if (!draft) return null;
            const fullName = `${user.firstName} ${user.lastName}`.trim();
            const supervisorName = user.supervisor
              ? `${user.supervisor.firstName} ${user.supervisor.lastName}`.trim()
              : t("none");

            return (
              <article className="acquisition-card" key={user.userId}>
                <div className="acquisition-card-header">
                  <div>
                    <p className="request-id">{user.email}</p>
                    <h2>{fullName || user.email}</h2>
                  </div>
                  <span className="tracking-badge">
                    {tRoles(user.role)}
                  </span>
                </div>
                <div className="acquisition-details">
                  <span>{t("currentSupervisor")}: <strong>{supervisorName}</strong></span>
                </div>
                <div className="acquisition-form-fields">
                  <label className="acquisition-field">
                    {t("role")}
                    <select
                      value={draft.role}
                      onChange={(event) =>
                        updateDraft(user.userId, {
                          role: event.target.value as UserRole,
                          supervisorId:
                            event.target.value === "INTERN"
                              ? draft.supervisorId
                              : "",
                        })
                      }
                    >
                      {(["WAITING_ASSIGNMENT", "INTERN", "LAB_MEMBER", "ADMIN"] as UserRole[]).map(
                        (roleOption) => (
                          <option key={roleOption} value={roleOption}>
                            {tRoles(roleOption)}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {draft.role === "INTERN" && (
                    <label className="acquisition-field">
                      {t("supervisor")}
                      <select
                        value={draft.supervisorId}
                        onChange={(event) =>
                          updateDraft(user.userId, {
                            supervisorId: event.target.value,
                          })
                        }
                      >
                        <option value="">{t("selectSupervisor")}</option>
                        {supervisors.map((supervisor) => (
                          <option
                            key={supervisor.userId}
                            value={String(supervisor.userId)}
                          >
                            {supervisor.firstName} {supervisor.lastName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    className="button primary"
                    type="button"
                    disabled={savingId === user.userId}
                    onClick={() => void saveUser(user.userId)}
                  >
                    {savingId === user.userId ? t("saving") : t("save")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
