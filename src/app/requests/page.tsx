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
import { useFormatter, useTranslations } from "next-intl";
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

function statusTranslationKey(status: AssignmentRequestStatus) {
  switch (status) {
    case "PENDING_SUPERVISOR":
      return "pendingSupervisor";
    case "PENDING_ADMIN":
      return "pendingAdmin";
    case "PARTIALLY_APPROVED":
      return "partiallyApproved";
    case "APPROVED":
      return "approved";
    case "REFUSED":
      return "refused";
    case "CANCELED":
      return "canceled";
    default:
      return "pending";
  }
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
  const t = useTranslations("requests");
  const tStatus = useTranslations("statuses");
  const format = useFormatter();
  const tRef = useRef(t);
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
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      (role !== "ADMIN" && role !== "LAB_MEMBER")
    ) {
      return;
    }
    const controller = new AbortController();

    apiClient.assignments
      .list({}, controller.signal)
      .then(setRequests)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRequestListError(
            getErrorMessage(error, tRef.current("loadError")),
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
            getErrorMessage(error, tRef.current("inventoryLoadError")),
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
      statusFilter === "ALL" ||
      (statusFilter === "PENDING" &&
        (request.status === "PENDING" ||
          request.status === "PENDING_SUPERVISOR" ||
          request.status === "PENDING_ADMIN")) ||
      request.status === statusFilter;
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
          getErrorMessage(error, tRef.current("detailsLoadError")),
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
        t("requestRefreshError", {
          error: getErrorMessage(requestResult.reason, t("unknownError")),
        }),
      );
    }

    if (itemsResult.status === "fulfilled") {
      setStockItems(itemsResult.value);
      setInventoryError("");
    } else {
      setInventoryError(
        t("inventoryRefreshFailure", {
          error: getErrorMessage(itemsResult.reason, t("unknownError")),
        }),
      );
    }
  }

  async function supervisorReview(
    decision: "APPROVE" | "REFUSE",
  ) {
    if (selectedId === null || saving) return;
    setSaving(true);
    setReviewError("");
    try {
      const updated = await apiClient.assignments.supervisorReview(
        selectedId,
        decision,
      );
      setSelectedRequest(updated);
      setRequests((current) =>
        current.map((request) =>
          request.ResourceAssignmentRequestId === selectedId
            ? updated
            : request,
        ),
      );
    } catch (error) {
      setReviewError(
        getErrorMessage(
          error,
          decision === "APPROVE"
            ? t("supervisorApproveError")
            : t("supervisorRefuseError"),
        ),
      );
    } finally {
      setSaving(false);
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
          t("inventoryRefreshError"),
        );
        setInventoryError(message);
        setReviewError(
          t("decisionsSavedButInventoryFailed", { error: message }),
        );
      }
    } catch (error) {
      setReviewError(
        getErrorMessage(error, t("saveError")),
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
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
      </div>

      <div className="catalog-toolbar">
        <label className="search-field">
          <span className="sr-only">{t("searchLabel")}</span>
          <input
            type="search"
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="filter-select"
          aria-label={t("filterLabel")}
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as StatusFilter)
          }
        >
          <option value="PENDING">{tStatus("pending")}</option>
          <option value="PENDING_SUPERVISOR">
            {tStatus("pendingSupervisor")}
          </option>
          <option value="PENDING_ADMIN">{tStatus("pendingAdmin")}</option>
          <option value="ALL">{t("allStatuses")}</option>
          <option value="PARTIALLY_APPROVED">
            {tStatus("partiallyApproved")}
          </option>
          <option value="APPROVED">{tStatus("approved")}</option>
          <option value="REFUSED">{tStatus("refused")}</option>
          <option value="CANCELED">{tStatus("canceled")}</option>
        </select>
      </div>

      {inventoryError && (
        <p className="form-error" role="alert">
          {t("inventoryAvailability", { error: inventoryError })}
        </p>
      )}

      <div className="queue-list">
        {requestListError ? (
          <p className="form-error" role="alert">
            {requestListError}
          </p>
        ) : requestLoading ? (
          <div className="empty-state compact">
            <h3>{t("loading")}</h3>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state compact">
            <h3>{t("noMatches")}</h3>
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
                <strong>{t("user", { id: request.userId })}</strong>
                <span>{request.location}</span>
              </div>
              <div className="queue-purpose">
                <strong>{request.purpose}</strong>
                <span>
                  {t("lineItems", {
                    count: request.assignmentRequestItems.length,
                  })}
                </span>
              </div>
              <div className="queue-dates">
                <span>
                  {t("needed", {
                    date: format.dateTime(new Date(request.neededByDate), {
                      dateStyle: "medium",
                    }),
                  })}
                </span>
              </div>
              <span className={`status-badge ${statusClass(request.status)}`}>
                {tStatus(statusTranslationKey(request.status))}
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
            aria-label={t("closeRequest")}
            onClick={closeRequest}
          />
          <aside
            className="bundle-sheet review-sheet"
            aria-label={t("requestDetails")}
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">REQ-{selectedId}</p>
                <h2>{t("reviewTitle")}</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label={t("closeRequest")}
                onClick={closeRequest}
              >
                x
              </button>
            </div>
            <div className="review-content">
              {detailsLoading && (
                <div className="empty-state compact">
                  <h3>{t("loadingDetails")}</h3>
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
                      <span>{t("requester")}</span>
                      <strong>{t("user", { id: selectedRequest.userId })}</strong>
                    </div>
                    <span
                      className={`status-badge ${statusClass(
                        selectedRequest.status,
                      )}`}
                    >
                      {tStatus(statusTranslationKey(selectedRequest.status))}
                    </span>
                  </div>
                  <div className="review-purpose">
                    <span>{t("purpose")}</span>
                    <strong>{selectedRequest.purpose}</strong>
                    <small>
                      {t("location", { location: selectedRequest.location })}
                    </small>
                    <small>
                      {t("neededBy", {
                        date: format.dateTime(
                          new Date(selectedRequest.neededByDate),
                          { dateStyle: "medium" },
                        ),
                      })}
                    </small>
                    <small>
                      {t("returnBy", {
                        date: format.dateTime(
                          new Date(selectedRequest.returnDate),
                          { dateStyle: "medium" },
                        ),
                      })}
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
                        role === "ADMIN" &&
                        item.status === "PENDING" &&
                        selectedRequest?.status !== "PENDING_SUPERVISOR" &&
                        !readOnly;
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
                                {t("requested", {
                                  count: item.requestedQuantity,
                                  unit:
                                    trackingType === "SERIALIZED"
                                      ? t("serializedUnits")
                                      : t("bulkPieces"),
                                })}
                              </span>
                            </div>
                            <span
                              className={`tracking-badge ${trackingType.toLowerCase()}`}
                            >
                              {trackingType === "SERIALIZED"
                                ? t("serialized")
                                : t("bulk")}
                            </span>
                          </div>

                          {!isPending ? (
                            <div className="readonly-detail">
                              <span
                                className={`status-badge small ${item.status.toLowerCase()}`}
                              >
                                {tStatus(statusTranslationKey(item.status))}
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
                                    {t("outOfStock", {
                                      available: availableSerialized.length,
                                      requested: item.requestedQuantity,
                                    })}
                                  </p>
                                )}
                              {inventoryError && (
                                <p className="form-error" role="alert">
                                  {t("stockChoicesUnavailable")}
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
                                  {t("approve")}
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
                                  {t("refuse")}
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
                                      {t("selectExactly", {
                                        count: item.requestedQuantity,
                                        selected: draft.serialiazedStockIds.length,
                                      })}
                                    </small>
                                  </div>
                                )}

                              {decision === "APPROVED" &&
                                trackingType === "BULK" && (
                                  <div className="bulk-controls">
                                    <span>
                                      {t("availablePieces", {
                                        count: availableBulk,
                                      })}
                                    </span>
                                    <label>
                                      {t("approvedQuantity")}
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
                                        {t("lowStockWarning")}
                                      </p>
                                    )}
                                  </div>
                                )}

                              {decision === "REFUSED" && (
                                <label className="refusal-field">
                                  {t("refusalReason")}
                                  <input
                                    value={draft.refusalReason}
                                    onChange={(event) =>
                                      setRefusalReason(
                                        item.AssignmentRequestItemId,
                                        event.target.value,
                                      )
                                    }
                                    placeholder={t("refusalPlaceholder")}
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
                  {role === "LAB_MEMBER" &&
                    selectedRequest?.status === "PENDING_SUPERVISOR" && (
                      <div className="decision-actions submit-button">
                        <button
                          className="button primary"
                          type="button"
                          disabled={saving}
                          onClick={() => void supervisorReview("APPROVE")}
                        >
                          {saving ? t("supervisorSaving") : t("supervisorApprove")}
                        </button>
                        <button
                          className="decision-button danger"
                          type="button"
                          disabled={saving}
                          onClick={() => void supervisorReview("REFUSE")}
                        >
                          {t("supervisorRefuse")}
                        </button>
                      </div>
                    )}
                  {role === "ADMIN" &&
                    !readOnly &&
                    selectedRequest?.status !== "PENDING_SUPERVISOR" && (
                      <button
                        className="button primary submit-button"
                        type="button"
                        disabled={!hasValidDecision || saving}
                        onClick={save}
                      >
                        {saving ? t("saving") : t("saveDecisions")}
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
