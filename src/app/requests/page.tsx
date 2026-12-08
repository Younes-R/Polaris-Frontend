"use client";

import { useState } from "react";
import { usePolarisStore } from "../polaris-store";
import type { AssignmentRequest, AssignmentRequestItem } from "../polaris-types";

type Decision = "approve" | "refuse";

export default function RequestsPage() {
  const {
    requests,
    serializedUnits,
    bulkStocks,
    saveDecisions,
  } = usePolarisStore();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<AssignmentRequestItem[]>([]);

  const filtered = requests.filter((request) => {
    const matchesStatus =
      statusFilter === "all" || request.status === statusFilter;
    const query = search.toLowerCase();
    const matchesSearch =
      request.requesterName?.toLowerCase().includes(query) ||
      request.requesterEmail?.toLowerCase().includes(query) ||
      request.purpose.toLowerCase().includes(query);
    return matchesStatus && matchesSearch;
  });

  const selected =
    requests.find((request) => request.id === selectedId) ?? null;
  const readOnly =
    selected?.status === "approved" ||
    selected?.status === "refused" ||
    selected?.status === "cancelled";

  function openRequest(request: AssignmentRequest) {
    setSelectedId(request.id);
    setDecisions(
      request.items.map((item) => ({
        ...item,
        assignedUnitIds: item.assignedUnitIds ? [...item.assignedUnitIds] : [],
      })),
    );
  }

  function getDecision(item: AssignmentRequestItem): Decision | undefined {
    if (item.itemStatus === "approved") return "approve";
    if (item.itemStatus === "refused") return "refuse";
    return undefined;
  }

  function setDecision(
    itemId: string,
    decision: Decision,
  ) {
    setDecisions((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        if (decision === "refuse") {
          return {
            ...item,
            itemStatus: "refused",
            approvedQuantity: undefined,
            assignedUnitIds: [],
          };
        }

        if (item.trackingType === "serialized") {
          const available = serializedUnits.filter(
            (unit) =>
              unit.resourceModelId === item.resourceModelId &&
              unit.state === "in_service" &&
              !unit.isAssigned,
          );
          if (available.length === 0) return item;
          const quantity = Math.min(item.requestedQuantity, available.length);
          return {
            ...item,
            itemStatus: "approved",
            approvedQuantity: quantity,
            assignedUnitIds: available
              .slice(0, quantity)
              .map((unit) => unit.id),
            refusalReason: undefined,
          };
        }

        const stock = bulkStocks.find(
          (entry) => entry.resourceModelId === item.resourceModelId,
        );
        if ((stock?.quantity ?? 0) === 0) return item;
        const quantity = Math.min(
          item.requestedQuantity,
          stock?.quantity ?? 0,
        );
        return {
          ...item,
          itemStatus: "approved",
          approvedQuantity: quantity,
          assignedUnitIds: [],
          refusalReason: undefined,
        };
      }),
    );
  }

  function toggleUnit(itemId: string, unitId: string) {
    setDecisions((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const selectedIds = item.assignedUnitIds ?? [];
        const isSelected = selectedIds.includes(unitId);
        const nextIds = isSelected
          ? selectedIds.filter((id) => id !== unitId)
          : [...selectedIds, unitId];
        return {
          ...item,
          assignedUnitIds: nextIds,
          approvedQuantity: nextIds.length,
        };
      }),
    );
  }

  function setBulkQuantity(itemId: string, quantity: number) {
    setDecisions((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const stock = bulkStocks.find(
          (entry) => entry.resourceModelId === item.resourceModelId,
        );
        const safeQuantity = Math.max(
          1,
          Math.min(quantity, item.requestedQuantity, stock?.quantity ?? 0),
        );
        return { ...item, approvedQuantity: safeQuantity };
      }),
    );
  }

  function setRefusalReason(itemId: string, refusalReason: string) {
    setDecisions((current) =>
      current.map((item) =>
        item.id === itemId ? { ...item, refusalReason } : item,
      ),
    );
  }

  function isValid(item: AssignmentRequestItem) {
    if (item.itemStatus === "refused") return true;
    if (item.itemStatus !== "approved") return false;
    if (item.trackingType === "serialized") {
      return (
        (item.assignedUnitIds?.length ?? 0) > 0 &&
        (item.assignedUnitIds?.length ?? 0) ===
          Math.max(1, item.approvedQuantity ?? 0)
      );
    }
    return (item.approvedQuantity ?? 0) > 0;
  }

  const hasValidDecision = decisions.some(isValid);
  const hasInvalidApprovedSerialized = decisions.some(
    (item) =>
      item.itemStatus === "approved" &&
      item.trackingType === "serialized" &&
      (item.assignedUnitIds?.length ?? 0) !==
        Math.max(1, item.approvedQuantity ?? 0),
  );

  function save() {
    if (!selectedId || !hasValidDecision || hasInvalidApprovedSerialized) return;
    saveDecisions(selectedId, decisions);
  }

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
            placeholder="Search requester or purpose..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="filter-select"
          aria-label="Filter requests by status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="pending">Pending</option>
          <option value="all">All statuses</option>
          <option value="partially_approved">Partially approved</option>
          <option value="approved">Approved</option>
          <option value="refused">Refused</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="queue-list">
        {filtered.length === 0 ? (
          <div className="empty-state compact">
            <h3>No requests match this view</h3>
          </div>
        ) : (
          filtered.map((request) => (
            <button
              className="queue-row"
              type="button"
              key={request.id}
              onClick={() => openRequest(request)}
            >
              <div>
                <p className="request-id">{request.id}</p>
                <strong>{request.requesterName}</strong>
                <span>{request.requesterEmail}</span>
              </div>
              <div className="queue-purpose">
                <strong>{request.purpose}</strong>
                <span>{request.items.length} line items</span>
              </div>
              <div className="queue-dates">
                {request.neededByDate && (
                  <span>
                    Needed {new Date(request.neededByDate).toLocaleDateString()}
                  </span>
                )}
              </div>
              <span className={`status-badge ${request.status}`}>
                {request.status.replace("_", " ")}
              </span>
            </button>
          ))
        )}
      </div>

      {selected && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close request"
            onClick={() => setSelectedId(null)}
          />
          <aside className="bundle-sheet review-sheet" aria-label="Request details">
            <div className="sheet-header">
              <div>
                <p className="eyebrow">{selected.id}</p>
                <h2>Review request</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setSelectedId(null)}
              >
                x
              </button>
            </div>
            <div className="review-content">
              <div className="review-meta">
                <div>
                  <span>Requester</span>
                  <strong>{selected.requesterName}</strong>
                  <small>{selected.requesterEmail}</small>
                </div>
                <span className={`status-badge ${selected.status}`}>
                  {selected.status.replace("_", " ")}
                </span>
              </div>
              <div className="review-purpose">
                <span>Purpose</span>
                <strong>{selected.purpose}</strong>
                {selected.location && <small>Location: {selected.location}</small>}
              </div>

              <div className="review-items">
                {decisions.map((item) => {
                  const availableSerialized = serializedUnits.filter(
                    (unit) =>
                      unit.resourceModelId === item.resourceModelId &&
                      unit.state === "in_service" &&
                      (!unit.isAssigned ||
                        item.assignedUnitIds?.includes(unit.id)),
                  );
                  const stock = bulkStocks.find(
                    (entry) => entry.resourceModelId === item.resourceModelId,
                  );
                  const decision = getDecision(item);

                  return (
                    <section className="review-item" key={item.id}>
                      <div className="review-item-heading">
                        <div>
                          <strong>{item.resourceModelName}</strong>
                          <span>
                            Requested: {item.requestedQuantity}{" "}
                            {item.trackingType === "serialized"
                              ? "units"
                              : "pieces"}
                          </span>
                        </div>
                        <span className={`tracking-badge ${item.trackingType}`}>
                          {item.trackingType}
                        </span>
                      </div>

                      {readOnly ? (
                        <div className="readonly-detail">
                          <span className={`status-badge small ${item.itemStatus}`}>
                            {item.itemStatus}
                          </span>
                          {item.itemStatus === "approved" &&
                            item.trackingType === "serialized" &&
                            item.assignedUnitIds && (
                              <p>
                                {item.assignedUnitIds
                                  .map((id) => {
                                    const unit = serializedUnits.find(
                                      (entry) => entry.id === id,
                                    );
                                    if (!unit) {
                                      return `Unit status unavailable: ${id}`;
                                    }
                                    return `${unit.isAssigned ? "On loan" : "Returned to lab"}: ${unit.serialNumber}`;
                                  })
                                  .join(", ")}
                              </p>
                            )}
                          {item.itemStatus === "approved" &&
                            item.trackingType === "bulk" && (
                              <p>Approved quantity: {item.approvedQuantity} pieces</p>
                            )}
                          {item.refusalReason && (
                            <p>Reason: {item.refusalReason}</p>
                          )}
                        </div>
                      ) : (
                        <>
                          {item.trackingType === "serialized" &&
                          availableSerialized.length === 0 ? (
                            <>
                              <p className="out-of-stock">Out of stock</p>
                              <div className="decision-actions">
                                <button
                                  className="decision-button"
                                  type="button"
                                  disabled
                                >
                                  Approve
                                </button>
                                <button
                                  className={
                                    decision === "refuse"
                                      ? "decision-button danger active"
                                      : "decision-button danger"
                                  }
                                  type="button"
                                  onClick={() => setDecision(item.id, "refuse")}
                                >
                                  Refuse
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="decision-actions">
                              <button
                                className={
                                  decision === "approve"
                                    ? "decision-button active"
                                    : "decision-button"
                                }
                                type="button"
                                disabled={
                                  item.trackingType === "bulk" &&
                                  (stock?.quantity ?? 0) === 0
                                }
                                onClick={() => setDecision(item.id, "approve")}
                              >
                                Approve
                              </button>
                              <button
                                className={
                                  decision === "refuse"
                                    ? "decision-button danger active"
                                    : "decision-button danger"
                                }
                                type="button"
                                onClick={() => setDecision(item.id, "refuse")}
                              >
                                Refuse
                              </button>
                            </div>
                          )}

                          {decision === "approve" &&
                            item.trackingType === "serialized" && (
                              <div className="unit-selector">
                                {availableSerialized.map((unit) => {
                                  const checked =
                                    item.assignedUnitIds?.includes(unit.id) ??
                                    false;
                                  return (
                                    <label key={unit.id}>
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={
                                          !checked &&
                                          (item.assignedUnitIds?.length ?? 0) >=
                                            item.requestedQuantity
                                        }
                                        onChange={() =>
                                          toggleUnit(item.id, unit.id)
                                        }
                                      />
                                      <span>
                                        <strong>{unit.serialNumber}</strong>
                                        <small>{unit.location}</small>
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                          {decision === "approve" &&
                            item.trackingType === "bulk" && (
                              <div className="bulk-controls">
                                <span>
                                  Available: {stock?.quantity ?? 0} pieces
                                </span>
                                <label>
                                  Approved quantity
                                  <input
                                    type="number"
                                    min="1"
                                    max={Math.min(
                                      item.requestedQuantity,
                                      stock?.quantity ?? 0,
                                    )}
                                    value={item.approvedQuantity ?? 1}
                                    onChange={(event) =>
                                      setBulkQuantity(
                                        item.id,
                                        Number(event.target.value),
                                      )
                                    }
                                  />
                                </label>
                                {(stock?.quantity ?? 0) -
                                  (item.approvedQuantity ?? 0) <
                                  (stock?.lowQuantityThreshold ?? 0) && (
                                  <p className="low-stock">
                                    Low-stock warning: remaining quantity
                                    will drop below threshold.
                                  </p>
                                )}
                              </div>
                            )}

                          {decision === "refuse" && (
                            <label className="refusal-field">
                              Refusal reason (optional)
                              <input
                                value={item.refusalReason ?? ""}
                                onChange={(event) =>
                                  setRefusalReason(
                                    item.id,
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

              {!readOnly && (
                <button
                  className="button primary submit-button"
                  type="button"
                  disabled={!hasValidDecision || hasInvalidApprovedSerialized}
                  onClick={save}
                >
                  Save decisions
                </button>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
