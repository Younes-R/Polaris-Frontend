"use client";

import { useState, type FormEvent } from "react";
import { usePolarisStore } from "../polaris-store";
import type {
  AcquisitionFormState,
  BulkKitRowInput,
  NewResourceModelInput,
  SerializedAcquisitionRowInput,
} from "../polaris-types";

type ModelMode = AcquisitionFormState["modelMode"];

const emptySerializedRow = (): SerializedAcquisitionRowInput => ({
  serialNumber: "",
  location: "",
});

const emptyBulkRow = (): BulkKitRowInput => ({
  serialNumber: "",
  numberOfPieces: 1500,
});

export default function AcquisitionsPage() {
  const {
    acquisitions,
    resourceModels,
    serializedUnits,
    bulkStocks,
    registerAcquisition,
  } = usePolarisStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [modelMode, setModelMode] = useState<ModelMode>("existing");
  const [resourceModelId, setResourceModelId] = useState(
    resourceModels[0]?.id ?? "",
  );
  const [newModel, setNewModel] = useState<NewResourceModelInput>({
    name: "",
    description: "",
    trackingType: "serialized",
  });
  const [supplier, setSupplier] = useState("");
  const [acquisitionDate, setAcquisitionDate] = useState("");
  const [defaultLocation, setDefaultLocation] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [serializedRows, setSerializedRows] = useState<
    SerializedAcquisitionRowInput[]
  >([emptySerializedRow()]);
  const [bulkKitRows, setBulkKitRows] = useState<BulkKitRowInput[]>([
    emptyBulkRow(),
  ]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const existingModel = resourceModels.find(
    (model) => model.id === resourceModelId,
  );
  const trackingType =
    modelMode === "existing"
      ? existingModel?.trackingType
      : newModel.trackingType;
  const duplicateSerials = getDuplicateSerials(
    trackingType === "serialized"
      ? serializedRows.map((row) => row.serialNumber)
      : bulkKitRows.map((row) => row.serialNumber ?? ""),
    trackingType === "serialized"
      ? serializedUnits.map((unit) => unit.serialNumber)
      : bulkStocks.flatMap((stock) =>
          stock.serialNumber ? [stock.serialNumber] : [],
        ),
  );

  function resetForm() {
    setStep(1);
    setModelMode("existing");
    setResourceModelId(resourceModels[0]?.id ?? "");
    setNewModel({
      name: "",
      description: "",
      trackingType: "serialized",
    });
    setSupplier("");
    setAcquisitionDate("");
    setDefaultLocation("");
    setQuantity(1);
    setSerializedRows([emptySerializedRow()]);
    setBulkKitRows([emptyBulkRow()]);
    setError("");
  }

  function openForm() {
    resetForm();
    setDialogOpen(true);
  }

  function closeForm() {
    setDialogOpen(false);
    setError("");
  }

  function resizeRows(nextQuantity: number) {
    const safeQuantity =
      Number.isInteger(nextQuantity) && nextQuantity > 0 ? nextQuantity : 0;
    setQuantity(safeQuantity);
    if (safeQuantity === 0) return;
    setSerializedRows((current) =>
      Array.from({ length: safeQuantity }, (_, index) =>
        current[index] ?? emptySerializedRow(),
      ),
    );
    setBulkKitRows((current) =>
      Array.from({ length: safeQuantity }, (_, index) =>
        current[index] ?? emptyBulkRow(),
      ),
    );
  }

  function goToStepTwo() {
    setError("");
    setStep(2);
  }

  function goToStepThree() {
    if (modelMode === "existing" && !existingModel) {
      setError("Choose a resource model to continue.");
      return;
    }
    if (
      modelMode === "new" &&
      !newModel.name.trim()
    ) {
      setError("Enter a name for the new resource model.");
      return;
    }
    setError("");
    setStep(3);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!trackingType) {
      setError("Select or create a resource model first.");
      return;
    }
    if (
      !supplier.trim() ||
      !acquisitionDate ||
      !defaultLocation.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      setError("Complete the supplier, date, location, and quantity fields.");
      return;
    }
    if (
      trackingType === "serialized" &&
      serializedRows.some((row) => !row.serialNumber.trim())
    ) {
      setError("Enter a serial number for every serialized unit.");
      return;
    }
    if (
      trackingType === "bulk" &&
      bulkKitRows.some(
        (row) =>
          !Number.isInteger(row.numberOfPieces) || row.numberOfPieces < 1,
      )
    ) {
      setError("Every kit or box must have a positive whole-piece count.");
      return;
    }

    const form: AcquisitionFormState = {
      modelMode,
      resourceModelId:
        modelMode === "existing" ? resourceModelId : undefined,
      newModel: modelMode === "new" ? newModel : undefined,
      supplier,
      acquisitionDate,
      defaultLocation,
      quantity,
      serializedRows,
      bulkKitRows,
    };
    const acquisition = registerAcquisition(form);
    if (!acquisition) {
      setError("The acquisition could not be saved. Check the entered details.");
      return;
    }

    const addedUnits =
      trackingType === "serialized"
        ? `${quantity} serialized ${quantity === 1 ? "unit" : "units"}`
        : `${quantity} ${quantity === 1 ? "kit" : "kits"} (${acquisition.totalPiecesAdded} pieces)`;
    setSuccess(`${addedUnits} added for ${acquisition.resourceModelName}.`);
    setDialogOpen(false);
    resetForm();
  }

  return (
    <div className="acquisitions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Lab operations</p>
          <h1>Acquisitions</h1>
        </div>
        <button className="button primary" type="button" onClick={openForm}>
          Register new acquisition
        </button>
      </div>

      {success && (
        <p className="acquisition-success" role="status" aria-live="polite">
          {success}
        </p>
      )}

      {acquisitions.length === 0 ? (
        <div className="empty-state">
          <h2>No acquisitions recorded</h2>
          <p>Register incoming equipment or materials to update inventory.</p>
          <button className="button primary" type="button" onClick={openForm}>
            Register new acquisition
          </button>
        </div>
      ) : (
        <div className="acquisition-list">
          {acquisitions.map((acquisition) => (
            <article className="acquisition-card" key={acquisition.id}>
              <div className="acquisition-card-header">
                <div>
                  <p className="request-id">{acquisition.id}</p>
                  <h2>{acquisition.resourceModelName}</h2>
                </div>
                <span className={`tracking-badge ${acquisition.trackingType}`}>
                  {acquisition.trackingType}
                </span>
              </div>
              <div className="acquisition-details">
                <span>
                  Supplier: <strong>{acquisition.supplier}</strong>
                </span>
                <span>
                  Acquired:{" "}
                  <strong>
                    {new Date(
                      `${acquisition.acquisitionDate}T00:00:00`,
                    ).toLocaleDateString()}
                  </strong>
                </span>
                <span>
                  Location: <strong>{acquisition.defaultLocation}</strong>
                </span>
                <span>
                  {acquisition.trackingType === "serialized"
                    ? `${acquisition.quantity} ${acquisition.quantity === 1 ? "unit" : "units"}`
                    : `${acquisition.quantity} ${acquisition.quantity === 1 ? "kit" : "kits"} · ${acquisition.totalPiecesAdded} pieces`}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {dialogOpen && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close acquisition form"
            onClick={closeForm}
          />
          <aside
            className="bundle-sheet acquisition-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="acquisition-dialog-title"
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">Step {step} of 3</p>
                <h2 id="acquisition-dialog-title">
                  Register acquisition
                </h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={closeForm}
              >
                x
              </button>
            </div>

            {step === 1 && (
              <div className="acquisition-form">
                <div className="wizard-progress" aria-label="Step 1 of 3">
                  <span className="current">1. Model source</span>
                  <span>2. Resource model</span>
                  <span>3. Acquisition details</span>
                </div>
                <fieldset className="model-mode-options">
                  <legend>What are you acquiring?</legend>
                  <label>
                    <input
                      type="radio"
                      name="model-mode"
                      checked={modelMode === "existing"}
                      onChange={() => setModelMode("existing")}
                    />
                    Existing resource model
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="model-mode"
                      checked={modelMode === "new"}
                      onChange={() => setModelMode("new")}
                    />
                    Create a new resource model
                  </label>
                </fieldset>
                {error && <p className="form-error">{error}</p>}
                <div className="acquisition-form-actions">
                  <button
                    className="button secondary"
                    type="button"
                    onClick={closeForm}
                  >
                    Cancel
                  </button>
                  <button
                    className="button primary"
                    type="button"
                    onClick={goToStepTwo}
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="acquisition-form">
                <div className="wizard-progress" aria-label="Step 2 of 3">
                  <span>1. Model source</span>
                  <span className="current">2. Resource model</span>
                  <span>3. Acquisition details</span>
                </div>
                {modelMode === "existing" ? (
                  <>
                    <label className="acquisition-field">
                      Resource model
                      <select
                        value={resourceModelId}
                        onChange={(event) =>
                          setResourceModelId(event.target.value)
                        }
                      >
                        <option value="">Select a model</option>
                        {resourceModels.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {existingModel && (
                      <div className="selected-model-summary">
                        <span className={`tracking-badge ${existingModel.trackingType}`}>
                          {existingModel.trackingType}
                        </span>
                        <p>{existingModel.description}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="acquisition-form-fields">
                    <label className="acquisition-field">
                      Name <span aria-hidden="true">*</span>
                      <input
                        required
                        value={newModel.name}
                        onChange={(event) =>
                          setNewModel((current) => ({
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
                        value={newModel.description ?? ""}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        placeholder="Optional description"
                      />
                    </label>
                    <label className="acquisition-field">
                      Image URL (optional)
                      <input
                        type="url"
                        value={newModel.image ?? ""}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            image: event.target.value,
                          }))
                        }
                        placeholder="https://example.com/resource.jpg"
                      />
                    </label>
                    <label className="acquisition-field">
                      Tracking type
                      <select
                        value={newModel.trackingType}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            trackingType: event.target.value as "serialized" | "bulk",
                          }))
                        }
                      >
                        <option value="serialized">Serialized units</option>
                        <option value="bulk">Bulk pieces</option>
                      </select>
                    </label>
                    {newModel.trackingType === "bulk" && (
                      <label className="acquisition-field">
                        Low quantity threshold
                        <input
                          type="number"
                          min="0"
                          value={newModel.lowQuantityThreshold ?? ""}
                          onChange={(event) =>
                            setNewModel((current) => ({
                              ...current,
                              lowQuantityThreshold:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            }))
                          }
                        />
                      </label>
                    )}
                  </div>
                )}
                {error && <p className="form-error">{error}</p>}
                <div className="acquisition-form-actions">
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() => {
                      setError("");
                      setStep(1);
                    }}
                  >
                    Back
                  </button>
                  <button
                    className="button primary"
                    type="button"
                    onClick={goToStepThree}
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <form className="acquisition-form" onSubmit={handleSave}>
                <div className="wizard-progress" aria-label="Step 3 of 3">
                  <span>1. Model source</span>
                  <span>2. Resource model</span>
                  <span className="current">3. Acquisition details</span>
                </div>
                <div className="selected-model-summary">
                  <strong>
                    {modelMode === "existing"
                      ? existingModel?.name
                      : newModel.name || "New resource model"}
                  </strong>
                  <span className={`tracking-badge ${trackingType ?? ""}`}>
                    {trackingType ?? "Select tracking type"}
                  </span>
                </div>
                <div className="acquisition-form-fields">
                  <label className="acquisition-field">
                    Supplier <span aria-hidden="true">*</span>
                    <input
                      required
                      value={supplier}
                      onChange={(event) => setSupplier(event.target.value)}
                    />
                  </label>
                  <div className="acquisition-inline-fields">
                    <label className="acquisition-field">
                      Acquisition date <span aria-hidden="true">*</span>
                      <input
                        required
                        type="date"
                        value={acquisitionDate}
                        onChange={(event) =>
                          setAcquisitionDate(event.target.value)
                        }
                      />
                    </label>
                    <label className="acquisition-field">
                      Default location <span aria-hidden="true">*</span>
                      <input
                        required
                        value={defaultLocation}
                        onChange={(event) =>
                          setDefaultLocation(event.target.value)
                        }
                        placeholder="e.g. Lab A / Cabinet 1"
                      />
                    </label>
                  </div>
                  <label className="acquisition-field quantity-field">
                    {trackingType === "bulk"
                      ? "Number of kits / boxes"
                      : "Number of serialized units"}
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={quantity}
                      onChange={(event) =>
                        resizeRows(Number(event.target.value))
                      }
                    />
                  </label>

                  {trackingType === "serialized" && (
                    <div className="acquisition-row-section">
                      <h3>Serialized units</h3>
                      <p>
                        Add a serial number for each unit. Leave location blank
                        to use the default location.
                      </p>
                      {serializedRows.map((row, index) => (
                        <div className="acquisition-row" key={index}>
                          <span className="row-number">{index + 1}</span>
                          <label className="acquisition-field">
                            Serial number <span aria-hidden="true">*</span>
                            <input
                              required
                              value={row.serialNumber}
                              onChange={(event) =>
                                setSerializedRows((current) =>
                                  current.map((entry, rowIndex) =>
                                    rowIndex === index
                                      ? {
                                          ...entry,
                                          serialNumber: event.target.value,
                                        }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder="e.g. SN-OSC-001"
                            />
                          </label>
                          <label className="acquisition-field">
                            Location override
                            <input
                              value={row.location ?? ""}
                              onChange={(event) =>
                                setSerializedRows((current) =>
                                  current.map((entry, rowIndex) =>
                                    rowIndex === index
                                      ? {
                                          ...entry,
                                          location: event.target.value,
                                        }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder={defaultLocation || "Default location"}
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  )}

                  {trackingType === "bulk" && (
                    <div className="acquisition-row-section">
                      <h3>Bulk kits / boxes</h3>
                      <p>
                        Each row is one kit or box; pieces are counted
                        individually.
                      </p>
                      {bulkKitRows.map((row, index) => (
                        <div className="acquisition-row bulk-acquisition-row" key={index}>
                          <span className="row-number">{index + 1}</span>
                          <label className="acquisition-field">
                            Pieces in kit <span aria-hidden="true">*</span>
                            <input
                              required
                              type="number"
                              min="1"
                              step="1"
                              value={row.numberOfPieces}
                              onChange={(event) =>
                                setBulkKitRows((current) =>
                                  current.map((entry, rowIndex) =>
                                    rowIndex === index
                                      ? {
                                          ...entry,
                                          numberOfPieces: Number(
                                            event.target.value,
                                          ),
                                        }
                                      : entry,
                                  ),
                                )
                              }
                            />
                          </label>
                          <label className="acquisition-field">
                            Serial tag (optional)
                            <input
                              value={row.serialNumber ?? ""}
                              onChange={(event) =>
                                setBulkKitRows((current) =>
                                  current.map((entry, rowIndex) =>
                                    rowIndex === index
                                      ? {
                                          ...entry,
                                          serialNumber: event.target.value,
                                        }
                                      : entry,
                                  ),
                                )
                              }
                              placeholder="Optional tag"
                            />
                          </label>
                        </div>
                      ))}
                      <p className="bulk-piece-total">
                        Total pieces to add:{" "}
                        {bulkKitRows.reduce(
                          (total, row) => total + (row.numberOfPieces || 0),
                          0,
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {duplicateSerials.length > 0 && (
                  <p className="duplicate-warning" role="status">
                    Duplicate serial tag{duplicateSerials.length === 1 ? "" : "s"}{" "}
                    found: {duplicateSerials.join(", ")}. You can still save,
                    but please verify the tags.
                  </p>
                )}
                {error && <p className="form-error">{error}</p>}
                <div className="acquisition-form-actions">
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() => {
                      setError("");
                      setStep(2);
                    }}
                  >
                    Back
                  </button>
                  <button className="button primary" type="submit">
                    Save acquisition
                  </button>
                </div>
              </form>
            )}
          </aside>
        </>
      )}
    </div>
  );
}

function getDuplicateSerials(current: string[], existing: string[]) {
  const seen = new Set(existing.map((serial) => serial.trim().toLowerCase()));
  const duplicates = new Set<string>();

  for (const serial of current) {
    const normalized = serial.trim().toLowerCase();
    if (!normalized) continue;
    if (seen.has(normalized)) duplicates.add(serial.trim());
    seen.add(normalized);
  }

  return [...duplicates];
}
