"use client";

import { useState, type FormEvent } from "react";
import { usePolarisStore } from "../polaris-store";
import { StockItemsBatchInput } from "../stock-items-batch-input";
import type {
  BulkKitRowInput,
  NewResourceModelInput,
  ResourceEventType,
  SerializedStockRowInput,
  SerializedUnit,
} from "../polaris-types";

type InventoryTab = "stock" | "loans" | "events";
type InventoryDialog = { mode: "return" | "event"; unitId: string };
type ReturnChoice = "working_order" | ResourceEventType;

const emptySerializedRow = (): SerializedStockRowInput => ({
  serialNumber: "",
  location: "",
});

const emptyBulkRow = (): BulkKitRowInput => ({
  serialNumber: "",
  numberOfPieces: 1500,
});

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
    registerResourceModel,
  } = usePolarisStore();
  const [activeTab, setActiveTab] = useState<InventoryTab>("stock");
  const [dialog, setDialog] = useState<InventoryDialog | null>(null);
  const [resourceFormOpen, setResourceFormOpen] = useState(false);
  const [resourceStep, setResourceStep] = useState<1 | 2>(1);
  const [newResource, setNewResource] = useState<NewResourceModelInput>({
    name: "",
    description: "",
    trackingType: "serialized",
  });
  const [addInitialStock, setAddInitialStock] = useState(false);
  const [initialStockLocation, setInitialStockLocation] = useState("");
  const [initialStockQuantity, setInitialStockQuantity] = useState(1);
  const [initialSerializedRows, setInitialSerializedRows] = useState<
    SerializedStockRowInput[]
  >([emptySerializedRow()]);
  const [initialBulkKitRows, setInitialBulkKitRows] = useState<
    BulkKitRowInput[]
  >([emptyBulkRow()]);
  const [resourceError, setResourceError] = useState("");
  const [resourceSuccess, setResourceSuccess] = useState("");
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

  function resetResourceForm() {
    setResourceStep(1);
    setNewResource({
      name: "",
      description: "",
      trackingType: "serialized",
    });
    setAddInitialStock(false);
    setInitialStockLocation("");
    setInitialStockQuantity(1);
    setInitialSerializedRows([emptySerializedRow()]);
    setInitialBulkKitRows([emptyBulkRow()]);
    setResourceError("");
  }

  function openResourceForm() {
    resetResourceForm();
    setResourceSuccess("");
    setResourceFormOpen(true);
  }

  function closeResourceForm() {
    setResourceFormOpen(false);
    setResourceError("");
  }

  function resizeInitialStockRows(quantity: number) {
    const safeQuantity =
      Number.isInteger(quantity) && quantity > 0 ? quantity : 0;
    setInitialStockQuantity(safeQuantity);
    setInitialSerializedRows((current) =>
      Array.from({ length: safeQuantity }, (_, index) =>
        current[index] ?? emptySerializedRow(),
      ),
    );
    setInitialBulkKitRows((current) =>
      Array.from({ length: safeQuantity }, (_, index) =>
        current[index] ?? emptyBulkRow(),
      ),
    );
  }

  function continueToInitialStock() {
    if (!newResource.name.trim()) {
      setResourceError("Enter a name for the new resource model.");
      return;
    }
    if (
      newResource.lowQuantityThreshold !== undefined &&
      (!Number.isInteger(newResource.lowQuantityThreshold) ||
        newResource.lowQuantityThreshold < 0)
    ) {
      setResourceError("Enter a non-negative whole-number stock threshold.");
      return;
    }
    setResourceError("");
    setResourceStep(2);
  }

  function handleCreateResource() {
    if (resourceStep !== 2) {
      continueToInitialStock();
      return;
    }

    setResourceError("");

    if (!newResource.name.trim()) {
      setResourceError("Enter a name for the new resource model.");
      return;
    }

    if (addInitialStock) {
      if (
        !initialStockLocation.trim() ||
        !Number.isInteger(initialStockQuantity) ||
        initialStockQuantity < 1
      ) {
        setResourceError(
          "Enter a default location and a positive whole-number quantity.",
        );
        return;
      }
      if (
        newResource.trackingType === "serialized" &&
        initialSerializedRows.some((row) => !row.serialNumber.trim())
      ) {
        setResourceError("Enter a serial number for every unit.");
        return;
      }
      if (
        newResource.trackingType === "bulk" &&
        initialBulkKitRows.some(
          (row) =>
            !Number.isInteger(row.numberOfPieces) || row.numberOfPieces < 1,
        )
      ) {
        setResourceError("Every kit or box must have a positive piece count.");
        return;
      }
    }

    const model = registerResourceModel(
      newResource,
      addInitialStock
        ? {
            defaultLocation: initialStockLocation,
            quantity: initialStockQuantity,
            serializedRows: initialSerializedRows,
            bulkKitRows: initialBulkKitRows,
          }
        : undefined,
    );
    if (!model) {
      setResourceError("The resource could not be saved. Check the details.");
      return;
    }

    const stockSummary = !addInitialStock
      ? "with no initial stock"
      : newResource.trackingType === "serialized"
        ? `with ${initialStockQuantity} serialized ${initialStockQuantity === 1 ? "unit" : "units"}`
        : `with ${initialStockQuantity} ${initialStockQuantity === 1 ? "kit" : "kits"} and ${initialBulkKitRows.reduce((total, row) => total + row.numberOfPieces, 0)} pieces`;
    setResourceSuccess(`${model.name} created ${stockSummary}.`);
    setResourceFormOpen(false);
    resetResourceForm();
  }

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
        <button className="button primary" type="button" onClick={openResourceForm}>
          Add new resource
        </button>
      </div>

      {resourceSuccess && (
        <p className="acquisition-success" role="status" aria-live="polite">
          {resourceSuccess}
        </p>
      )}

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

      {resourceFormOpen && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close new resource form"
            onClick={closeResourceForm}
          />
          <aside
            className="bundle-sheet acquisition-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-resource-dialog-title"
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">Step {resourceStep} of 2</p>
                <h2 id="new-resource-dialog-title">Add new resource</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={closeResourceForm}
              >
                x
              </button>
            </div>

            <div className="acquisition-form">
              <div
                className="wizard-progress resource-wizard-progress"
                aria-label={`Step ${resourceStep} of 2`}
              >
                <span className={resourceStep === 1 ? "current" : ""}>
                  1. Resource details
                </span>
                <span className={resourceStep === 2 ? "current" : ""}>
                  2. Initial stock
                </span>
              </div>

              {resourceStep === 1 ? (
                <div className="acquisition-form-fields">
                  <label className="acquisition-field">
                    Name <span aria-hidden="true">*</span>
                    <input
                      required
                      value={newResource.name}
                      onChange={(event) =>
                        setNewResource((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      placeholder="e.g. USB-C Oscilloscope"
                    />
                  </label>
                  <label className="acquisition-field">
                    Description
                    <textarea
                      value={newResource.description ?? ""}
                      onChange={(event) =>
                        setNewResource((current) => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      placeholder="Optional description"
                    />
                  </label>
                  <label className="acquisition-field">
                    Image URL <span className="optional-label">(optional)</span>
                    <input
                      type="url"
                      value={newResource.image ?? ""}
                      onChange={(event) =>
                        setNewResource((current) => ({
                          ...current,
                          image: event.target.value,
                        }))
                      }
                      placeholder="https://example.com/resource.jpg"
                    />
                  </label>
                  <div className="acquisition-inline-fields">
                    <label className="acquisition-field">
                      Tracking type
                      <select
                        value={newResource.trackingType}
                        onChange={(event) =>
                          setNewResource((current) => ({
                            ...current,
                            trackingType:
                              event.target.value === "bulk"
                                ? "bulk"
                                : "serialized",
                          }))
                        }
                      >
                        <option value="serialized">Serialized units</option>
                        <option value="bulk">Bulk pieces</option>
                      </select>
                    </label>
                    <label className="acquisition-field">
                      Low stock threshold{" "}
                      <span className="optional-label">(optional)</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={newResource.lowQuantityThreshold ?? ""}
                        onChange={(event) =>
                          setNewResource((current) => ({
                            ...current,
                            lowQuantityThreshold:
                              event.target.value === ""
                                ? undefined
                                : Number(event.target.value),
                          }))
                        }
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  <label className="resource-stock-toggle">
                    <input
                      type="checkbox"
                      checked={addInitialStock}
                      onChange={(event) =>
                        setAddInitialStock(event.target.checked)
                      }
                    />
                    Add existing on-hand stock now?
                  </label>
                  {addInitialStock && (
                    <>
                      <div className="acquisition-form-fields">
                        <label className="acquisition-field">
                          Default location <span aria-hidden="true">*</span>
                          <input
                            required
                            value={initialStockLocation}
                            onChange={(event) =>
                              setInitialStockLocation(event.target.value)
                            }
                            placeholder="e.g. Lab A / Cabinet 1"
                          />
                        </label>
                        <label className="acquisition-field quantity-field">
                          {newResource.trackingType === "bulk"
                            ? "Number of kits / boxes"
                            : "Number of serialized units"}
                          <input
                            required
                            type="number"
                            min="1"
                            step="1"
                            value={initialStockQuantity}
                            onChange={(event) =>
                              resizeInitialStockRows(
                                Number(event.target.value),
                              )
                            }
                          />
                        </label>
                      </div>
                      <StockItemsBatchInput
                        trackingType={newResource.trackingType}
                        serializedRows={initialSerializedRows}
                        bulkKitRows={initialBulkKitRows}
                        defaultLocation={initialStockLocation}
                        existingSerials={
                          newResource.trackingType === "serialized"
                            ? serializedUnits.map((unit) => unit.serialNumber)
                            : bulkStocks.flatMap((stock) =>
                                stock.serialNumber
                                  ? [stock.serialNumber]
                                  : [],
                              )
                        }
                        onSerializedRowsChange={setInitialSerializedRows}
                        onBulkKitRowsChange={setInitialBulkKitRows}
                      />
                    </>
                  )}
                  {!addInitialStock && (
                    <p className="inventory-empty">
                      The resource will be created with zero initial stock.
                    </p>
                  )}
                </>
              )}

              {resourceError && (
                <p className="form-error" role="alert">
                  {resourceError}
                </p>
              )}
              <div className="acquisition-form-actions">
                {resourceStep === 1 ? (
                  <>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={closeResourceForm}
                    >
                      Cancel
                    </button>
                    <button
                      className="button primary"
                      type="button"
                      onClick={continueToInitialStock}
                    >
                      Continue
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => {
                        setResourceError("");
                        setResourceStep(1);
                      }}
                    >
                      Back
                    </button>
                    <button
                      className="button primary"
                      type="button"
                      onClick={handleCreateResource}
                    >
                      Create resource
                    </button>
                  </>
                )}
              </div>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
