"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  apiClient,
  type UpdateProfilePayload,
  type UserProfile,
} from "@/lib/api";
import { useAuth } from "../auth-provider";

export default function ProfilePage() {
  const { status } = useAuth();
  const t = useTranslations("profile");
  const tRoles = useTranslations("roles");
  const tRef = useRef(t);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [formError, setFormError] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (status !== "authenticated") return;
    const controller = new AbortController();
    (async () => {
      try {
        setLoading(true);
        setLoadError("");
        const loaded = await apiClient.users.getMyProfile();
        if (controller.signal.aborted) return;
        if (!loaded) {
          setProfile(null);
          setLoadError(tRef.current("profileLoadError"));
        } else {
          setProfile(loaded);
          setFirstName(loaded.firstName);
          setLastName(loaded.lastName);
          setPhoneNumber(
            loaded.phoneNumber === null ? "" : String(loaded.phoneNumber),
          );
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : tRef.current("profileLoadError"),
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [status]);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setFormError("");
    setFeedback("");

    const payload: UpdateProfilePayload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    };
    if (phoneNumber.trim() !== "") {
      const parsed = Number(phoneNumber.trim());
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
        setFormError(t("invalidPhoneNumber"));
        return;
      }
      payload.phoneNumber = parsed;
    }

    setSaving(true);
    try {
      const updated = await apiClient.users.updateMyProfile(payload);
      setProfile((current) =>
        current
          ? {
              ...current,
              ...updated,
              supervisorId: current.supervisorId,
              supervisor: current.supervisor,
            }
          : current,
      );
      setFeedback(t("profileUpdatedSuccess"));
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : t("profileUpdateError"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="acquisitions-page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">{t("eyebrow")}</p>
            <h1>{t("title")}</h1>
          </div>
        </div>
        <div className="empty-state">
          <h2>{t("loading")}</h2>
        </div>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="acquisitions-page">
        <div className="page-heading">
          <div>
            <p className="eyebrow">{t("eyebrow")}</p>
            <h1>{t("title")}</h1>
          </div>
        </div>
        {loadError && (
          <p className="form-error" role="alert">
            {loadError}
          </p>
        )}
      </div>
    );
  }

  const supervisorName = profile.supervisor
    ? `${profile.supervisor.firstName} ${profile.supervisor.lastName}`.trim()
    : "";

  return (
    <div className="acquisitions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
      </div>
      <p className="inventory-empty">{t("subtitle")}</p>

      <div className="acquisition-list">
        <article className="acquisition-card">
          <h2>{t("accountInfoTitle")}</h2>
          <div className="acquisition-details">
            <span>
              {t("emailLabel")}: <strong>{profile.email}</strong>
            </span>
            <span>
              {t("roleLabel")}: <strong>{tRoles(profile.role)}</strong>
            </span>
          </div>
          <div className="acquisition-form-fields">
            {profile.supervisor && supervisorName ? (
              <div className="selected-model-summary">
                <div>
                  <p className="eyebrow">{t("supervisorTitle")}</p>
                  <strong>{supervisorName}</strong>
                  <p>{profile.supervisor.email}</p>
                </div>
              </div>
            ) : (
              <p className="inventory-empty">{t("noSupervisorAssigned")}</p>
            )}
          </div>
        </article>

        <article className="acquisition-card">
          <h2>{t("editProfileTitle")}</h2>
          {feedback && (
            <p className="add-feedback" role="status">
              {feedback}
            </p>
          )}
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <form className="acquisition-form-fields" onSubmit={handleSave}>
            <label className="acquisition-field">
              {t("firstNameLabel")}
              <input
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </label>
            <label className="acquisition-field">
              {t("lastNameLabel")}
              <input
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
              />
            </label>
            <label className="acquisition-field">
              {t("phoneNumberLabel")}
              <input
                inputMode="numeric"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
              />
            </label>
            <button
              className="button primary submit-button"
              type="submit"
              disabled={saving}
            >
              {saving ? t("savingChanges") : t("saveChanges")}
            </button>
          </form>
        </article>
      </div>
    </div>
  );
}
