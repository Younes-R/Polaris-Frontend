"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  apiClient,
  type AssignmentRequestResponse,
  type AssignmentRequestStatus,
} from "@/lib/api";
import { useAuth } from "../auth-provider";
import type { AssignmentRequest } from "../polaris-types";
import { useFormatter, useTranslations } from "next-intl";

export default function MyRequestsPage() {
  const { role, status } = useAuth();
  const t = useTranslations("myRequests");
  const tStatus = useTranslations("statuses");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const tRef = useRef(t);
  const [requests, setRequests] = useState<AssignmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingRequestId, setDeletingRequestId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const reloadRequests = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiClient.assignments.listMine(signal);
      if (signal?.aborted) return;
      setRequests(
        result.map((request) =>
          mapAssignmentRequest(request, (id) =>
            tRef.current("resourceFallback", { id }),
          ),
        ),
      );
      setRequestError("");
    } catch (error) {
      if (signal?.aborted) return;
      setRequestError(
        error instanceof Error
          ? error.message
          : tRef.current("loadError"),
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      (role !== "ADMIN" && role !== "LAB_MEMBER")
    ) {
      return;
    }
    const controller = new AbortController();
    apiClient.assignments
      .listMine(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRequests(
          result.map((request) =>
            mapAssignmentRequest(request, (id) =>
              tRef.current("resourceFallback", { id }),
            ),
          ),
        );
        setRequestError("");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRequestError(
          error instanceof Error
            ? error.message
            : tRef.current("loadError"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [role, status]);

  async function handleDelete(request: AssignmentRequest) {
    if (request.status !== "pending") {
      setActionError(t("deletePendingOnly"));
      return;
    }

    const requestId = Number(request.id);
    if (!Number.isInteger(requestId) || requestId < 1) {
      setActionError(t("invalidRequestId"));
      return;
    }

    setDeletingRequestId(request.id);
    setActionError("");
    try {
      await apiClient.assignments.delete(requestId);
      setRequests((current) =>
        current.filter((entry) => entry.id !== request.id),
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : t("deleteError"),
      );
      if (error instanceof ApiError && error.isConflict) {
        setRefreshing(true);
        await reloadRequests();
        setRefreshing(false);
      }
    } finally {
      setDeletingRequestId(null);
    }
  }

  return (
    <div className="requests-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
        <Link className="button secondary" href="/catalog">
          {t("browseCatalog")}
        </Link>
      </div>

      {(requestError || actionError) && (
        <p className="form-error" role="alert">
          {actionError || requestError}
        </p>
      )}

      {refreshing && <p role="status">{t("refreshing")}</p>}

      {loading ? (
        <p role="status">{t("loading")}</p>
      ) : requests.length === 0 && requestError ? (
        <div className="empty-state">
          <h2>{t("couldNotLoad")}</h2>
          <button
            className="button secondary"
            type="button"
            onClick={() => {
              setLoading(true);
              void reloadRequests();
            }}
          >
            {t("retry")}
          </button>
        </div>
      ) : requests.length === 0 && !requestError ? (
        <div className="empty-state">
          <h2>{t("emptyTitle")}</h2>
          <p>{t("emptyHint")}</p>
          <Link className="button primary" href="/catalog">
            {t("browseCatalog")}
          </Link>
        </div>
      ) : (
        <div className="request-list">
          {requests.map((request) => (
            <article className="request-card" key={request.id}>
              <div className="request-header">
                <div>
                  <p className="request-id">{request.id}</p>
                  <h2>{request.purpose}</h2>
                </div>
                <span className={`status-badge ${request.status}`}>
                  {tStatus(statusTranslationKey(request.status))}
                </span>
              </div>
              {request.status === "pending" && (
                <button
                  className="text-button"
                  type="button"
                  disabled={deletingRequestId === request.id}
                  onClick={() => void handleDelete(request)}
                >
                  {deletingRequestId === request.id
                    ? t("deleting")
                    : t("deleteRequest")}
                </button>
              )}
              <div className="request-meta">
                {request.location && (
                  <span>{t("location", { location: request.location })}</span>
                )}
                {request.neededByDate && (
                  <span>
                    {t("neededBy", {
                      date: format.dateTime(new Date(request.neededByDate), {
                        dateStyle: "medium",
                      }),
                    })}
                  </span>
                )}
                {request.returnDate && (
                  <span>
                    {t("returnDate", {
                      date: format.dateTime(new Date(request.returnDate), {
                        dateStyle: "medium",
                      }),
                    })}
                  </span>
                )}
                <span>
                  {t("submitted", {
                    date: format.dateTime(new Date(request.createdAt), {
                      dateStyle: "medium",
                    }),
                  })}
                </span>
              </div>
              <div className="request-items">
                {request.items.map((item) => (
                  <div className="request-item" key={item.id}>
                    <div>
                      <strong>{item.resourceModelName}</strong>
                      <span>
                        {item.trackingType === "serialized"
                          ? t("serialized")
                          : t("bulkPieces")}
                      </span>
                    </div>
                    <div className="request-item-right">
                      <span>
                        {item.requestedQuantity}{" "}
                        {tCommon("units", {
                          count: item.requestedQuantity,
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function mapAssignmentRequest(
  request: AssignmentRequestResponse,
  formatResourceFallback: (resourceModelId: number) => string,
): AssignmentRequest {
  return {
    id: String(request.ResourceAssignmentRequestId),
    userId: String(request.userId),
    status: mapRequestStatus(request.status),
    purpose: request.purpose,
    location: request.location,
    neededByDate: request.neededByDate,
    returnDate: request.returnDate,
    createdAt: request.createdAt,
    reviewedByUserId:
      request.reviewedByUserId === null
        ? undefined
        : String(request.reviewedByUserId),
    items: request.assignmentRequestItems.map((item) => ({
      id: String(item.AssignmentRequestItemId),
      resourceModelId: String(item.resourceModelId),
      resourceModelName:
        item.resourceModel?.name ?? formatResourceFallback(item.resourceModelId),
      trackingType:
        item.resourceModel?.trackingType === "BULK" ? "bulk" : "serialized",
      requestedQuantity: item.requestedQuantity,
      itemStatus: mapItemStatus(item.status),
    })),
  };
}

function mapItemStatus(
  status: AssignmentRequestResponse["assignmentRequestItems"][number]["status"],
): AssignmentRequest["items"][number]["itemStatus"] {
  switch (status) {
    case "APPROVED":
      return "approved";
    case "REFUSED":
      return "refused";
    default:
      return "pending";
  }
}

function mapRequestStatus(
  status: AssignmentRequestStatus,
): AssignmentRequest["status"] {
  switch (status) {
    case "PARTIALLY_APPROVED":
      return "partially_approved";
    case "APPROVED":
      return "approved";
    case "REFUSED":
      return "refused";
    case "CANCELED":
      return "cancelled";
    default:
      return "pending";
  }
}

function statusTranslationKey(status: AssignmentRequest["status"]) {
  switch (status) {
    case "cancelled":
      return "canceled";
    case "partially_approved":
      return "partiallyApproved";
    default:
      return status;
  }
}
