"use client";

import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  apiClient,
  type AssignmentRequestDetailResponse,
  type AssignmentRequestResponse,
  type AssignmentRequestStatus,
  type ItemsResponse,
  type ReviewAssignmentItemDto,
  type TrackingType,
} from "@/lib/api";
import { useAuth } from "../auth-provider";

type Decision = "APPROVED" | "REFUSED";
type StatusFilter = "ALL" | AssignmentRequestStatus;
type AssignmentRequestDetailItem =
  AssignmentRequestDetailResponse["assignmentRequestItems"][number];

type ReviewDecisionDraft = {
  item: AssignmentRequestDetailItem;
  decision?: Decision;
  serialiazedStockIds: number[];
  approvedQuantity?: number;
  refusalReason: string;
};

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function statusClass(status: AssignmentRequestStatus) {
  return status === "CANCELED" ? "cancelled" : status.toLowerCase();
}

function createDecisionDrafts(
  request: AssignmentRequestDetailResponse,
): ReviewDecisionDraft[] {
  return request.assignmentRequestItems.map((item) => ({
    item,
    serialiazedStockIds: [],
    refusalReason: "",
  }));
}

function getAvailableBulkQuantity(
  items: ItemsResponse | null,
  resourceModelId: number,
) {
  return (
    items?.[1]
      .filter((stock) => stock.resourceModelId === resourceModelId)
      .reduce((total, stock) => total + stock.quantity, 0) ?? 0
  );
}

export default function RequestsPage() {
  const { role, status } = useAuth();
  const [requests, setRequests] = useState<AssignmentRequestResponse[]>([]);
  const [stockItems, setStockItems] = useState<ItemsResponse | null>(null);
  const [requestLoading, setRequestLoading] = useState(true);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [requestListError, setRequestListError] = useState("");
  const [inventoryError, setInventoryError] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("PENDING");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedRequest, setSelectedRequest] =
    useState<AssignmentRequestDetailResponse | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [decisions, setDecisions] = useState<ReviewDecisionDraft[]>([]);
  const [reviewError, setReviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const detailController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    const controller = new AbortController();

    apiClient.assignments
      .list({}, controller.signal)
      .then(setRequests)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRequestListError(
            getErrorMessage(error, "Requests could not be loaded."),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRequestLoading(false);
      });

    apiClient.items
      .list(controller.signal)
      .then(setStockItems)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setInventoryError(
            getErrorMessage(error, "Inventory availability could not be loaded."),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setInventoryLoading(false);
      });

    return () => controller.abort();
  }, [role, status]);

  const query = search.trim().toLowerCase();
  const filtered = requests.filter((request) => {
    const matchesStatus =
      statusFilter === "ALL" || request.status === statusFilter;
    const matchesSearch =
      `user ${request.userId}`.includes(query) ||
      String(request.userId).includes(query) ||
      request.purpose.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });

  const readOnly =
    selectedRequest?.status === "APPROVED" ||
    selectedRequest?.status === "REFUSED" ||
    selectedRequest?.status === "CANCELED";

  async function openRequest(requestId: number) {
    detailController.current?.abort();
    const controller = new AbortController();
    detailController.current = controller;
    setSelectedId(requestId);
    setSelectedRequest(null);
    setDecisions([]);
    setDetailsError("");
    setReviewError("");
    setDetailsLoading(true);

    try {
      const request = await apiClient.assignments.get(
        requestId,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSelectedRequest(request);
      setDecisions(createDecisionDrafts(request));
      setRequests((current) =>
        current.map((entry) =>
          entry.ResourceAssignmentRequestId === requestId ? request : entry,
        ),
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        setDetailsError(
          getErrorMessage(error, "Request details could not be loaded."),
        );
      }
    } finally {
      if (!controller.signal.aborted) setDetailsLoading(false);
    }
  }

  function closeRequest() {
    detailController.current?.abort();
    detailController.current = null;
    setSelectedId(null);
    setSelectedRequest(null);
    setDetailsError("");
    setReviewError("");
  }

  function setDecision(itemId: number, decision: Decision) {
    setDecisions((current) =>
      current.map((draft) => {
        if (draft.item.AssignmentRequestItemId !== itemId) return draft;

        if (decision === "REFUSED") {
          return {
            ...draft,
            decision,
            serialiazedStockIds: [],
            approvedQuantity: undefined,
          };
        }

        const trackingType = draft.item.resourceModel.trackingType;
        if (trackingType === "SERIALIZED") {
          if (draft.decision === "APPROVED") return draft;
          const available = (stockItems?.[0] ?? []).filter(
            (unit) =>
              unit.resourceModelId === draft.item.resourceModelId &&
              unit.state === "IN_SERVICE" &&
              !unit.isAssigned,
          );
          if (available.length < draft.item.requestedQuantity) return draft;
          return {
            ...draft,
            decision,
            serialiazedStockIds: available
              .slice(0, draft.item.requestedQuantity)
              .map((unit) => unit.serialiazedStockId),
            approvedQuantity: undefined,
            refusalReason: "",
          };
        }

        const availableQuantity = getAvailableBulkQuantity(
          stockItems,
          draft.item.resourceModelId,
        );
        if (availableQuantity < 1) return draft;
        if (draft.decision === "APPROVED") return draft;
        return {
          ...draft,
          decision,
          serialiazedStockIds: [],
          approvedQuantity: Math.min(
            draft.item.requestedQuantity,
            availableQuantity,
          ),
          refusalReason: "",
        };
      }),
    );
  }

  function toggleUnit(itemId: number, unitId: number) {
    setDecisions((current) =>
      current.map((draft) => {
        if (draft.item.AssignmentRequestItemId !== itemId) return draft;
        const isSelected = draft.serialiazedStockIds.includes(unitId);
        if (
          !isSelected &&
          draft.serialiazedStockIds.length >= draft.item.requestedQuantity
        ) {
          return draft;
        }
        return {
          ...draft,
          serialiazedStockIds: isSelected
            ? draft.serialiazedStockIds.filter((id) => id !== unitId)
            : [...draft.serialiazedStockIds, unitId],
        };
      }),
    );
  }

  function setBulkQuantity(itemId: number, quantity: number) {
    setDecisions((current) =>
      current.map((draft) => {
        if (draft.item.AssignmentRequestItemId !== itemId) return draft;
        const availableQuantity = getAvailableBulkQuantity(
          stockItems,
          draft.item.resourceModelId,
        );
        return {
          ...draft,
          approvedQuantity: Math.max(
            1,
            Math.min(
              quantity,
              draft.item.requestedQuantity,
              availableQuantity,
            ),
          ),
        };
      }),
    );
  }

  function setRefusalReason(itemId: number, refusalReason: string) {
    setDecisions((current) =>
      current.map((draft) =>
        draft.item.AssignmentRequestItemId === itemId
          ? { ...draft, refusalReason }
          : draft,
      ),
    );
  }

  function isValidDecision(draft: ReviewDecisionDraft) {
    if (draft.item.status !== "PENDING") return false;
    if (draft.decision === "REFUSED") return true;
    if (draft.decision !== "APPROVED") return false;
    if (inventoryLoading || inventoryError || stockItems === null) return false;

    if (draft.item.resourceModel.trackingType === "SERIALIZED") {
      return (
        draft.serialiazedStockIds.length === draft.item.requestedQuantity
      );
    }

    const availableQuantity = getAvailableBulkQuantity(
      stockItems,
      draft.item.resourceModelId,
    );
    return (
      (draft.approvedQuantity ?? 0) >= 1 &&
      (draft.approvedQuantity ?? 0) <= draft.item.requestedQuantity &&
      (draft.approvedQuantity ?? 0) <= availableQuantity
    );
  }

  const hasValidDecision = decisions.some(isValidDecision);

  async function refreshAfterConflict(requestId: number) {
    const [requestResult, itemsResult] = await Promise.allSettled([
      apiClient.assignments.get(requestId),
      apiClient.items.list(),
    ]);

    if (requestResult.status === "fulfilled") {
      setSelectedRequest(requestResult.value);
      setRequests((current) =>
        current.map((request) =>
          request.ResourceAssignmentRequestId === requestId
            ? requestResult.value
            : request,
        ),
      );
      setDecisions(createDecisionDrafts(requestResult.value));
      setDetailsError("");
    } else {
      setDetailsError(
        `The request could not be refreshed: ${getErrorMessage(
          requestResult.reason,
          "Unknown error.",
        )}`,
      );
    }

    if (itemsResult.status === "fulfilled") {
      setStockItems(itemsResult.value);
      setInventoryError("");
    } else {
      setInventoryError(
        `Inventory availability could not be refreshed: ${getErrorMessage(
          itemsResult.reason,
          "Unknown error.",
        )}`,
      );
    }
  }

  async function save() {
    if (selectedId === null || !hasValidDecision || saving) return;

    const payload = decisions.flatMap((draft): ReviewAssignmentItemDto[] => {
      if (!isValidDecision(draft) || !draft.decision) return [];

      const decision: ReviewAssignmentItemDto = {
        assignmentRequestItemId: draft.item.AssignmentRequestItemId,
        decision: draft.decision,
      };

      if (draft.decision === "REFUSED") {
        const refusalReason = draft.refusalReason.trim();
        if (refusalReason) decision.refusalReason = refusalReason;
      } else if (draft.item.resourceModel.trackingType === "SERIALIZED") {
        decision.serialiazedStockIds = draft.serialiazedStockIds;
      } else {
        decision.approvedQuantity = draft.approvedQuantity;
      }

      return [decision];
    });

    const [firstDecision, ...remainingDecisions] = payload;
    if (!firstDecision) return;

    setSaving(true);
    setReviewError("");
    try {
      const updated = await apiClient.assignments.review(selectedId, {
        decisions: [firstDecision, ...remainingDecisions],
      });
      const submittedItemIds = new Set(
        payload.map((decision) => decision.assignmentRequestItemId),
      );
      setSelectedRequest(updated);
      setRequests((current) =>
        current.map((request) =>
          request.ResourceAssignmentRequestId === selectedId ? updated : request,
        ),
      );
      setDecisions((current) => {
        const previousDrafts = new Map(
          current.map((draft) => [
            draft.item.AssignmentRequestItemId,
            draft,
          ]),
        );
        return createDecisionDrafts(updated).map((draft) => {
          const itemId = draft.item.AssignmentRequestItemId;
          const previous = previousDrafts.get(itemId);
          return draft.item.status === "PENDING" &&
            !submittedItemIds.has(itemId) &&
            previous
            ? { ...previous, item: draft.item }
            : draft;
        });
      });

      try {
        setStockItems(await apiClient.items.list());
        setInventoryError("");
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Inventory availability could not be refreshed.",
        );
        setInventoryError(message);
        setReviewError(
          `Decisions were saved, but inventory could not be refreshed: ${message}`,
        );
      }
    } catch (error) {
      setReviewError(
        getErrorMessage(error, "The decisions could not be saved."),
      );
      if (error instanceof ApiError && error.isConflict) {
        await refreshAfterConflict(selectedId);
      }
    } finally {
      setSaving(false);
    }
  }

  const serializedStocks = stockItems?.[0] ?? [];

  return (
    <div className="requests-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Lab operations</p>
          <h1>Request queue</h1>
        </div>
      </div>

      <div className="catalog-toolbar">
        <label className="search-field">
          <span className="sr-only">Search requests</span>
          <input
            type="search"
            placeholder="Search user ID or purpose..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="filter-select"
          aria-label="Filter requests by status"
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as StatusFilter)
          }
        >
          <option value="PENDING">Pending</option>
          <option value="ALL">All statuses</option>
          <option value="PARTIALLY_APPROVED">Partially approved</option>
          <option value="APPROVED">Approved</option>
          <option value="REFUSED">Refused</option>
          <option value="CANCELED">Canceled</option>
        </select>
      </div>

      {inventoryError && (
        <p className="form-error" role="alert">
          Inventory availability: {inventoryError}
        </p>
      )}

      <div className="queue-list">
        {requestListError ? (
          <p className="form-error" role="alert">
            {requestListError}
          </p>
        ) : requestLoading ? (
          <div className="empty-state compact">
            <h3>Loading requests…</h3>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state compact">
            <h3>No requests match this view</h3>
          </div>
        ) : (
          filtered.map((request) => (
            <button
              className="queue-row"
              type="button"
              key={request.ResourceAssignmentRequestId}
              onClick={() =>
                openRequest(request.ResourceAssignmentRequestId)
              }
            >
              <div>
                <p className="request-id">
                  REQ-{request.ResourceAssignmentRequestId}
                </p>
                <strong>User #{request.userId}</strong>
                <span>{request.location}</span>
              </div>
              <div className="queue-purpose">
                <strong>{request.purpose}</strong>
                <span>
                  {request.assignmentRequestItems.length} line items
                </span>
              </div>
              <div className="queue-dates">
                <span>
                  Needed {new Date(request.neededByDate).toLocaleDateString()}
                </span>
              </div>
              <span className={`status-badge ${statusClass(request.status)}`}>
                {request.status.replace("_", " ").toLowerCase()}
              </span>
            </button>
          ))
        )}
      </div>

      {selectedId !== null && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close request"
            onClick={closeRequest}
          />
          <aside
            className="bundle-sheet review-sheet"
            aria-label="Request details"
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">REQ-{selectedId}</p>
                <h2>Review request</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={closeRequest}
              >
                x
              </button>
            </div>
            <div className="review-content">
              {detailsLoading && (
                <div className="empty-state compact">
                  <h3>Loading request details…</h3>
                </div>
              )}
              {detailsError && (
                <p className="form-error" role="alert">
                  {detailsError}
                </p>
              )}
              {selectedRequest && (
                <>
                  <div className="review-meta">
                    <div>
                      <span>Requester</span>
                      <strong>User #{selectedRequest.userId}</strong>
                    </div>
                    <span
                      className={`status-badge ${statusClass(
                        selectedRequest.status,
                      )}`}
                    >
                      {selectedRequest.status.replace("_", " ").toLowerCase()}
                    </span>
                  </div>
                  <div className="review-purpose">
                    <span>Purpose</span>
                    <strong>{selectedRequest.purpose}</strong>
                    <small>Location: {selectedRequest.location}</small>
                    <small>
                      Needed by{" "}
                      {new Date(
                        selectedRequest.neededByDate,
                      ).toLocaleDateString()}
                    </small>
                    <small>
                      Return by{" "}
                      {new Date(
                        selectedRequest.returnDate,
                      ).toLocaleDateString()}
                    </small>
                  </div>

                  <div className="review-items">
                    {decisions.map((draft) => {
                      const item = draft.item;
                      const trackingType: TrackingType =
                        item.resourceModel.trackingType;
                      const availableSerialized = serializedStocks.filter(
                        (unit) =>
                          unit.resourceModelId === item.resourceModelId &&
                          unit.state === "IN_SERVICE" &&
                          (!unit.isAssigned ||
                            draft.serialiazedStockIds.includes(
                              unit.serialiazedStockId,
                            )),
                      );
                      const availableBulk = getAvailableBulkQuantity(
                        stockItems,
                        item.resourceModelId,
                      );
                      const decision = draft.decision;
                      const isPending =
                        item.status === "PENDING" && !readOnly;
                      const canApprove =
                        !inventoryLoading &&
                        !inventoryError &&
                        stockItems !== null &&
                        (trackingType === "SERIALIZED"
                          ? availableSerialized.length >=
                            item.requestedQuantity
                          : availableBulk > 0);

                      return (
                        <section
                          className="review-item"
                          key={item.AssignmentRequestItemId}
                        >
                          <div className="review-item-heading">
                            <div>
                              <strong>{item.resourceModel.name}</strong>
                              <span>
                                Requested: {item.requestedQuantity}{" "}
                                {trackingType === "SERIALIZED"
                                  ? "units"
                                  : "pieces"}
                              </span>
                            </div>
                            <span
                              className={`tracking-badge ${trackingType.toLowerCase()}`}
                            >
                              {trackingType.toLowerCase()}
                            </span>
                          </div>

                          {!isPending ? (
                            <div className="readonly-detail">
                              <span
                                className={`status-badge small ${item.status.toLowerCase()}`}
                              >
                                {item.status.toLowerCase()}
                              </span>
                            </div>
                          ) : (
                            <>
                              {stockItems !== null &&
                                !inventoryLoading &&
                                trackingType === "SERIALIZED" &&
                                availableSerialized.length <
                                  item.requestedQuantity && (
                                  <p className="out-of-stock" role="status">
                                    {availableSerialized.length} of{" "}
                                    {item.requestedQuantity} serialized units
                                    are available; this request must be
                                    fulfilled in full.
                                  </p>
                                )}
                              {inventoryError && (
                                <p className="form-error" role="alert">
                                  Stock choices are unavailable until inventory
                                  reloads.
                                </p>
                              )}
                              <div className="decision-actions">
                                <button
                                  className={
                                    decision === "APPROVED"
                                      ? "decision-button active"
                                      : "decision-button"
                                  }
                                  type="button"
                                  disabled={!canApprove}
                                  onClick={() =>
                                    setDecision(
                                      item.AssignmentRequestItemId,
                                      "APPROVED",
                                    )
                                  }
                                >
                                  Approve
                                </button>
                                <button
                                  className={
                                    decision === "REFUSED"
                                      ? "decision-button danger active"
                                      : "decision-button danger"
                                  }
                                  type="button"
                                  onClick={() =>
                                    setDecision(
                                      item.AssignmentRequestItemId,
                                      "REFUSED",
                                    )
                                  }
                                >
                                  Refuse
                                </button>
                              </div>

                              {decision === "APPROVED" &&
                                trackingType === "SERIALIZED" && (
                                  <div className="unit-selector">
                                    {availableSerialized.map((unit) => {
                                      const checked =
                                        draft.serialiazedStockIds.includes(
                                          unit.serialiazedStockId,
                                        );
                                      return (
                                        <label
                                          key={unit.serialiazedStockId}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={
                                              !checked &&
                                              draft.serialiazedStockIds
                                                .length >=
                                                item.requestedQuantity
                                            }
                                            onChange={() =>
                                              toggleUnit(
                                                item.AssignmentRequestItemId,
                                                unit.serialiazedStockId,
                                              )
                                            }
                                          />
                                          <span>
                                            <strong>{unit.serialNumber}</strong>
                                            <small>{unit.location}</small>
                                          </span>
                                        </label>
                                      );
                                    })}
                                    <small>
                                      Select exactly {item.requestedQuantity}{" "}
                                      units (
                                      {draft.serialiazedStockIds.length}{" "}
                                      selected).
                                    </small>
                                  </div>
                                )}

                              {decision === "APPROVED" &&
                                trackingType === "BULK" && (
                                  <div className="bulk-controls">
                                    <span>
                                      Available: {availableBulk} pieces
                                    </span>
                                    <label>
                                      Approved quantity
                                      <input
                                        type="number"
                                        min="1"
                                        max={Math.min(
                                          item.requestedQuantity,
                                          availableBulk,
                                        )}
                                        value={draft.approvedQuantity ?? 1}
                                        onChange={(event) =>
                                          setBulkQuantity(
                                            item.AssignmentRequestItemId,
                                            Number(event.target.value),
                                          )
                                        }
                                      />
                                    </label>
                                    {availableBulk -
                                      (draft.approvedQuantity ?? 0) <
                                      item.resourceModel
                                        .lowQuantityThreshold && (
                                      <p className="low-stock">
                                        Low-stock warning: remaining quantity
                                        will drop below threshold.
                                      </p>
                                    )}
                                  </div>
                                )}

                              {decision === "REFUSED" && (
                                <label className="refusal-field">
                                  Refusal reason (optional)
                                  <input
                                    value={draft.refusalReason}
                                    onChange={(event) =>
                                      setRefusalReason(
                                        item.AssignmentRequestItemId,
                                        event.target.value,
                                      )
                                    }
                                    placeholder="Reason for refusal"
                                  />
                                </label>
                              )}
                            </>
                          )}
                        </section>
                      );
                    })}
                  </div>

                  {reviewError && (
                    <p className="form-error" role="alert">
                      {reviewError}
                    </p>
                  )}
                  {!readOnly && (
                    <button
                      className="button primary submit-button"
                      type="button"
                      disabled={!hasValidDecision || saving}
                      onClick={save}
                    >
                      {saving ? "Saving…" : "Save decisions"}
                    </button>
                  )}
                </>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
