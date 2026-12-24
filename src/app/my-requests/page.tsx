"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  apiClient,
  type AssignmentRequestResponse,
  type AssignmentRequestStatus,
} from "@/lib/api";
import { useAuth } from "../auth-provider";
import type { AssignmentRequest } from "../polaris-types";

export default function MyRequestsPage() {
  const { role, status } = useAuth();
  const [requests, setRequests] = useState<AssignmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingRequestId, setDeletingRequestId] = useState<string | null>(
    null,
  );

  const reloadRequests = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiClient.assignments.listMine(signal);
      if (signal?.aborted) return;
      setRequests(result.map(mapAssignmentRequest));
      setRequestError("");
    } catch (error) {
      if (signal?.aborted) return;
      setRequestError(
        error instanceof Error
          ? error.message
          : "Your requests could not be loaded.",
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
        setRequests(result.map(mapAssignmentRequest));
        setRequestError("");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRequestError(
          error instanceof Error
            ? error.message
            : "Your requests could not be loaded.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [role, status]);

  async function handleDelete(request: AssignmentRequest) {
    if (request.status !== "pending") {
      setActionError("Only pending requests can be deleted.");
      return;
    }

    const requestId = Number(request.id);
    if (!Number.isInteger(requestId) || requestId < 1) {
      setActionError("This request has an invalid identifier and cannot be deleted.");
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
          : "The request could not be deleted.",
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
          <p className="eyebrow">Your activity</p>
          <h1>My requests</h1>
        </div>
        <Link className="button secondary" href="/catalog">
          Browse catalog
        </Link>
      </div>

      {(requestError || actionError) && (
        <p className="form-error" role="alert">
          {actionError || requestError}
        </p>
      )}

      {refreshing && <p role="status">Refreshing requests…</p>}

      {loading ? (
        <p role="status">Loading your requests…</p>
      ) : requests.length === 0 && requestError ? (
        <div className="empty-state">
          <h2>Requests could not be loaded</h2>
          <button
            className="button secondary"
            type="button"
            onClick={() => {
              setLoading(true);
              void reloadRequests();
            }}
          >
            Try again
          </button>
        </div>
      ) : requests.length === 0 && !requestError ? (
        <div className="empty-state">
          <h2>No requests yet</h2>
          <p>Build a bundle in the catalog to submit your first request.</p>
          <Link className="button primary" href="/catalog">
            Browse catalog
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
                  {request.status.replace("_", " ")}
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
                    ? "Deleting…"
                    : "Delete request"}
                </button>
              )}
              <div className="request-meta">
                {request.location && <span>Location: {request.location}</span>}
                {request.neededByDate && (
                  <span>
                    Needed by:{" "}
                    {new Date(request.neededByDate).toLocaleDateString()}
                  </span>
                )}
                {request.returnDate && (
                  <span>
                    Return: {new Date(request.returnDate).toLocaleDateString()}
                  </span>
                )}
                <span>
                  Submitted: {new Date(request.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="request-items">
                {request.items.map((item) => (
                  <div className="request-item" key={item.id}>
                    <div>
                      <strong>{item.resourceModelName}</strong>
                      <span>
                        {item.trackingType === "serialized"
                          ? "Serialized"
                          : "Bulk pieces"}
                      </span>
                    </div>
                    <div className="request-item-right">
                      <span>
                        {item.requestedQuantity}{" "}
                        {item.requestedQuantity === 1 ? "unit" : "units"}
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
        item.resourceModel?.name ?? `Resource ${item.resourceModelId}`,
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
