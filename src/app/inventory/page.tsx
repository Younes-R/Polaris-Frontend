"use client";

import { useState, type FormEvent } from "react";
import { usePolarisStore } from "../polaris-store";
import type { ResourceEventType, SerializedUnit } from "../polaris-types";

type InventoryTab = "stock" | "loans" | "events";
type InventoryDialog = { mode: "return" | "event"; unitId: string };
type ReturnChoice = "working_order" | ResourceEventType;

const eventLabels: Record<ResourceEventType, string> = {
  breakdown: "Breakdown",
  repair: "Repair",
  preventive_maintenance: "Preventive maintenance",
};

function formatEventType(type: ResourceEventType) {
  return eventLabels[type];
}

export default function InventoryPage() {
  const {
    serializedUnits,
    bulkStocks,
    requests,
    events,
    resourceModels,
    processUnitReturn,
    logUnitEvent,
  } = usePolarisStore();
  const [activeTab, setActiveTab] = useState<InventoryTab>("stock");
  const [dialog, setDialog] = useState<InventoryDialog | null>(null);
  const [returnChoice, setReturnChoice] =
    useState<ReturnChoice>("working_order");
  const [eventType, setEventType] =
    useState<ResourceEventType>("breakdown");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const selectedUnit = dialog
    ? serializedUnits.find((unit) => unit.id === dialog.unitId)
    : undefined;
  const activeLoans = serializedUnits.filter((unit) => unit.isAssigned);

  function openDialog(mode: InventoryDialog["mode"], unitId: string) {
    setDialog({ mode, unitId });
    setReturnChoice("working_order");
    setEventType("breakdown");
    setDescription("");
    setError("");
  }

  function closeDialog() {
    setDialog(null);
    setError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) return;

    let saved = false;
    if (dialog.mode === "return") {
      saved =
        returnChoice === "working_order"
          ? processUnitReturn(dialog.unitId)
          : processUnitReturn(dialog.unitId, {
              type: returnChoice,
              description,
            });
    } else {
      saved = logUnitEvent(dialog.unitId, { type: eventType, description });
    }

    if (!saved) {
      setError(
        dialog.mode === "return"
          ? "This unit is no longer marked as assigned."
          : "The event could not be recorded for this unit.",
      );
      return;
    }
    closeDialog();
  }

  function getLoanForUnit(unit: SerializedUnit) {
    const request = requests.find((entry) =>
      entry.items.some((item) => item.assignedUnitIds?.includes(unit.id)),
    );
    const item = request?.items.find((entry) =>
      entry.assignedUnitIds?.includes(unit.id),
    );
    return { request, item };
  }

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Stock overview</p>
          <h1>Inventory</h1>
        </div>
      </div>

      <div className="inventory-tabs" role="tablist" aria-label="Inventory views">
        <button
          id="stock-tab"
          className={activeTab === "stock" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "stock"}
          aria-controls="stock-panel"
          onClick={() => setActiveTab("stock")}
        >
          Stock
        </button>
        <button
          id="loans-tab"
          className={activeTab === "loans" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "loans"}
          aria-controls="loans-panel"
          onClick={() => setActiveTab("loans")}
        >
          Active loans / returns
          <span className="count-badge">{activeLoans.length}</span>
        </button>
        <button
          id="events-tab"
          className={activeTab === "events" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "events"}
          aria-controls="events-panel"
          onClick={() => setActiveTab("events")}
        >
          Event history
          <span className="count-badge">{events.length}</span>
        </button>
      </div>

      {activeTab === "stock" && (
        <section
          className="inventory-grid"
          id="stock-panel"
          role="tabpanel"
          aria-labelledby="stock-tab"
        >
          {resourceModels.map((resource) => {
            if (resource.trackingType === "serialized") {
              const units = serializedUnits.filter(
                (unit) => unit.resourceModelId === resource.id,
              );
              const available = units.filter(
                (unit) =>
                  unit.state === "in_service" && !unit.isAssigned,
              ).length;

              return (
                <article className="inventory-card" key={resource.id}>
                  <div className="inventory-card-header">
                    <div>
                      <span className="tracking-badge serialized">
                        Serialized
                      </span>
                      <h2>{resource.name}</h2>
                    </div>
                    <strong>{available} available</strong>
                  </div>
                  {units.length === 0 ? (
                    <p className="inventory-empty">No tracked units</p>
                  ) : (
                    <div className="unit-list">
                      {units.map((unit) => (
                        <div className="unit-row" key={unit.id}>
                          <div>
                            <strong>{unit.serialNumber}</strong>
                            <span>{unit.location}</span>
                          </div>
                          <div className="unit-statuses">
                            <span className={`unit-state ${unit.state}`}>
                              {unit.state.replace("_", " ")}
                            </span>
                            <span
                              className={
                                unit.isAssigned
                                  ? "assignment-state assigned"
                                  : "assignment-state"
                              }
                            >
                              {unit.isAssigned ? "Assigned" : "Available"}
                            </span>
                            <button
                              className="text-button inventory-action"
                              type="button"
                              onClick={() => openDialog("event", unit.id)}
                            >
                              Log event
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            }

            const stocks = bulkStocks.filter(
              (entry) => entry.resourceModelId === resource.id,
            );
            const totalQuantity = stocks.reduce(
              (total, stock) => total + stock.quantity,
              0,
            );
            const threshold =
              stocks[0]?.lowQuantityThreshold ?? resource.lowQuantityThreshold;
            const low = totalQuantity < (threshold ?? 0);

            return (
              <article className="inventory-card" key={resource.id}>
                <div className="inventory-card-header">
                  <div>
                    <span className="tracking-badge bulk">Bulk pieces</span>
                    <h2>{resource.name}</h2>
                  </div>
                  <div className="bulk-total">
                    <strong>{totalQuantity}</strong>
                    <span>pieces</span>
                  </div>
                </div>
                {low && (
                  <div className="low-stock inventory-low">
                    Low stock: below {threshold} piece
                    threshold
                  </div>
                )}
                {stocks.length === 0 ? (
                  <p className="inventory-empty">No tracked stock</p>
                ) : (
                  <div className="bulk-stock-list">
                    {stocks.map((stock) => (
                      <div className="bulk-stock-row" key={stock.id}>
                        <div>
                          <span>{stock.location}</span>
                          {stock.serialNumber && (
                            <small>Tag: {stock.serialNumber}</small>
                          )}
                        </div>
                        <strong>{stock.quantity} pieces</strong>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {activeTab === "loans" && (
        <section
          className="loan-list"
          id="loans-panel"
          role="tabpanel"
          aria-labelledby="loans-tab"
        >
          {activeLoans.length === 0 ? (
            <div className="empty-state">
              <h2>No active loans</h2>
              <p>Assigned serialized units will appear here.</p>
            </div>
          ) : (
            activeLoans.map((unit) => {
              const { request } = getLoanForUnit(unit);
              const resource = resourceModels.find(
                (entry) => entry.id === unit.resourceModelId,
              );
              return (
                <article className="loan-card" key={unit.id}>
                  <div className="loan-card-main">
                    <div>
                      <p className="eyebrow">{resource?.name ?? "Equipment"}</p>
                      <h2>{unit.serialNumber}</h2>
                      <p>{unit.location}</p>
                    </div>
                    <button
                      className="button primary"
                      type="button"
                      onClick={() => openDialog("return", unit.id)}
                    >
                      Return unit
                    </button>
                  </div>
                  {request ? (
                    <div className="loan-meta">
                      <span>
                        Request: <strong>{request.id}</strong>
                      </span>
                      <span>
                        Borrower:{" "}
                        <strong>
                          {request.requesterName ?? request.userId}
                        </strong>
                      </span>
                      {request.requesterEmail && (
                        <span>{request.requesterEmail}</span>
                      )}
                      {request.returnDate && (
                        <span>
                          Due:{" "}
                          {new Date(request.returnDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="inventory-empty">
                      No linked request details are available for this unit.
                    </p>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {activeTab === "events" && (
        <section
          className="event-list"
          id="events-panel"
          role="tabpanel"
          aria-labelledby="events-tab"
        >
          {events.length === 0 ? (
            <div className="empty-state">
              <h2>No equipment events yet</h2>
              <p>
                Breakdown, repair, and preventive maintenance events will be
                recorded here.
              </p>
            </div>
          ) : (
            events.map((event) => (
              <article className="event-card" key={event.id}>
                <div className="event-card-heading">
                  <div>
                    <p className="eyebrow">{event.resourceModelName}</p>
                    <h2>{formatEventType(event.type)}</h2>
                  </div>
                  <time dateTime={event.createdAt}>
                    {new Date(event.createdAt).toLocaleString()}
                  </time>
                </div>
                <div className="event-meta">
                  <span>Unit: {event.serialNumber}</span>
                  <span>Logged by: {event.loggedByName ?? event.loggedByUserId}</span>
                </div>
                {event.description && (
                  <p className="event-description">{event.description}</p>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {dialog && selectedUnit && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close equipment action"
            onClick={closeDialog}
          />
          <aside
            className="bundle-sheet inventory-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-dialog-title"
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">{selectedUnit.serialNumber}</p>
                <h2 id="inventory-dialog-title">
                  {dialog.mode === "return" ? "Process return" : "Log equipment event"}
                </h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={closeDialog}
              >
                x
              </button>
            </div>
            <form className="inventory-dialog-form" onSubmit={handleSubmit}>
              <p className="inventory-dialog-location">
                {resourceModels.find(
                  (resource) => resource.id === selectedUnit.resourceModelId,
                )?.name}{" "}
                · {selectedUnit.location}
              </p>
              {dialog.mode === "return" ? (
                <label>
                  Return condition
                  <select
                    value={returnChoice}
                    onChange={(event) =>
                      setReturnChoice(event.target.value as ReturnChoice)
                    }
                  >
                    <option value="working_order">Working order</option>
                    <option value="breakdown">Breakdown</option>
                    <option value="repair">Repair completed</option>
                    <option value="preventive_maintenance">
                      Preventive maintenance
                    </option>
                  </select>
                </label>
              ) : (
                <label>
                  Event type
                  <select
                    value={eventType}
                    onChange={(event) =>
                      setEventType(event.target.value as ResourceEventType)
                    }
                  >
                    <option value="breakdown">Breakdown</option>
                    <option value="repair">Repair</option>
                    <option value="preventive_maintenance">
                      Preventive maintenance
                    </option>
                  </select>
                </label>
              )}
              {(dialog.mode === "event" ||
                returnChoice !== "working_order") && (
                <label>
                  Description <span className="optional-label">(optional)</span>
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Add event details if helpful"
                  />
                </label>
              )}
              {error && <p className="form-error">{error}</p>}
              <div className="inventory-dialog-actions">
                <button
                  className="button secondary"
                  type="button"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button className="button primary" type="submit">
                  {dialog.mode === "return" ? "Confirm return" : "Save event"}
                </button>
              </div>
            </form>
          </aside>
        </>
      )}
    </div>
  );
}
