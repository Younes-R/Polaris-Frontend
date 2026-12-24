"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  apiClient,
  type AcquisitionResponse,
  type CreateAcquisitionDto,
  type ItemsResponse,
  type ResourceWithStockResponse,
  type TrackingType as ApiTrackingType,
} from "@/lib/api";
import { useAuth } from "../auth-provider";
import { StockItemsBatchInput } from "../stock-items-batch-input";
import type {
  BulkKitRowInput,
  NewResourceModelInput,
  SerializedStockRowInput,
} from "../polaris-types";

type ModelMode = "existing" | "new";

const emptySerializedRow = (): SerializedStockRowInput => ({
  serialNumber: "",
  location: "",
});

const emptyBulkRow = (): BulkKitRowInput => ({
  serialNumber: "",
  numberOfPieces: 1500,
});

function toFormTrackingType(trackingType: ApiTrackingType) {
  return trackingType === "SERIALIZED" ? "serialized" : "bulk";
}

function toApiTrackingType(
  trackingType: NewResourceModelInput["trackingType"],
): ApiTrackingType {
  return trackingType === "serialized" ? "SERIALIZED" : "BULK";
}

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The request could not be completed.";
}

function formatDate(dateValue: string) {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? `${dateValue}T00:00:00`
      : dateValue,
  );
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString();
}

export default function AcquisitionsPage() {
  const { role, status } = useAuth();
  const [acquisitions, setAcquisitions] = useState<AcquisitionResponse[]>([]);
  const [resourceModels, setResourceModels] = useState<
    ResourceWithStockResponse[]
  >([]);
  const [stockItems, setStockItems] = useState<ItemsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [modelMode, setModelMode] = useState<ModelMode>("existing");
  const [resourceModelId, setResourceModelId] = useState("");
  const [newModel, setNewModel] = useState<NewResourceModelInput>({
    name: "",
    description: "",
    trackingType: "serialized",
    lowQuantityThreshold: 0,
  });
  const [supplier, setSupplier] = useState("");
  const [acquisitionDate, setAcquisitionDate] = useState("");
  const [defaultLocation, setDefaultLocation] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [serializedRows, setSerializedRows] = useState<
    SerializedStockRowInput[]
  >([emptySerializedRow()]);
  const [bulkKitRows, setBulkKitRows] = useState<BulkKitRowInput[]>([
    emptyBulkRow(),
  ]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const existingModel = resourceModels.find(
    (model) => String(model.resourceModelId) === resourceModelId,
  );
  const trackingType =
    modelMode === "existing"
      ? existingModel
        ? toFormTrackingType(existingModel.trackingType)
        : undefined
      : newModel.trackingType;

  const loadData = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([
        apiClient.acquisitions.list(signal),
        apiClient.resources.listWithStock(signal),
        apiClient.items.list(signal),
      ]),
    [],
  );

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    const controller = new AbortController();
    loadData(controller.signal)
      .then(([loadedAcquisitions, loadedResources, loadedItems]) => {
        if (controller.signal.aborted) return;
        setAcquisitions(loadedAcquisitions);
        setResourceModels(loadedResources);
        setStockItems(loadedItems);
        setResourceModelId((current) =>
          current || String(loadedResources[0]?.resourceModelId ?? ""),
        );
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [loadData, reloadKey, role, status]);

  function reloadData() {
    setLoadError("");
    setIsLoading(true);
    setReloadKey((current) => current + 1);
  }

  function resetForm() {
    setStep(1);
    setModelMode("existing");
    setResourceModelId(String(resourceModels[0]?.resourceModelId ?? ""));
    setNewModel({
      name: "",
      description: "",
      trackingType: "serialized",
      lowQuantityThreshold: 0,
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
    setSuccess("");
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
    if (modelMode === "new") {
      const threshold = newModel.lowQuantityThreshold;
      if (
        !newModel.name.trim() ||
        !newModel.description?.trim() ||
        threshold === undefined ||
        !Number.isInteger(threshold) ||
        threshold < 0
      ) {
        setError(
          "Enter a name, description, and non-negative whole-number threshold for the new model.",
        );
        return;
      }
    }
    setError("");
    setStep(3);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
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
      (serializedRows.length !== quantity ||
        serializedRows.some((row) => !row.serialNumber.trim()))
    ) {
      setError("Enter a serial number for every serialized unit.");
      return;
    }
    if (
      trackingType === "bulk" &&
      (bulkKitRows.length !== quantity ||
        bulkKitRows.some(
          (row) =>
            !row.serialNumber?.trim() ||
            !Number.isInteger(row.numberOfPieces) ||
            row.numberOfPieces < 1,
        ))
    ) {
      setError(
        "Enter a serial tag and positive whole-piece count for every bulk kit or box.",
      );
      return;
    }

    const base = {
      supplier: supplier.trim(),
      acquisitionDate,
      defaultLocation: defaultLocation.trim(),
    };
    const apiTrackingType = toApiTrackingType(trackingType);
    let body: CreateAcquisitionDto;

    if (modelMode === "existing") {
      const selectedResourceModelId = Number(resourceModelId);
      if (
        !Number.isInteger(selectedResourceModelId) ||
        selectedResourceModelId < 1
      ) {
        setError("Choose a valid resource model.");
        return;
      }
      body =
        trackingType === "serialized"
          ? {
              ...base,
              resourceModelId: selectedResourceModelId,
              serializedItems: serializedRows.map((row) => ({
                serialNumber: row.serialNumber.trim(),
                location: row.location?.trim() || undefined,
              })),
            }
          : {
              ...base,
              resourceModelId: selectedResourceModelId,
              bulkKits: bulkKitRows.map((row) => ({
                serialNumber: row.serialNumber?.trim() ?? "",
                numberOfPieces: row.numberOfPieces,
              })),
            };
    } else {
      const threshold = newModel.lowQuantityThreshold;
      if (
        threshold === undefined ||
        !Number.isInteger(threshold) ||
        threshold < 0
      ) {
        setError("Enter a non-negative whole-number stock threshold.");
        return;
      }
      const model = {
        name: newModel.name.trim(),
        description: newModel.description?.trim() ?? "",
        trackingType: apiTrackingType,
        lowQuantityThreshold: threshold,
      };
      body =
        trackingType === "serialized"
          ? {
              ...base,
              newModel: model,
              serializedItems: serializedRows.map((row) => ({
                serialNumber: row.serialNumber.trim(),
                location: row.location?.trim() || undefined,
              })),
            }
          : {
              ...base,
              newModel: model,
              bulkKits: bulkKitRows.map((row) => ({
                serialNumber: row.serialNumber?.trim() ?? "",
                numberOfPieces: row.numberOfPieces,
              })),
            };
    }

    const modelName =
      modelMode === "existing"
        ? existingModel?.name ?? "resource"
        : newModel.name.trim();
    const totalPieces = bulkKitRows.reduce(
      (total, row) => total + row.numberOfPieces,
      0,
    );
    const addedUnits =
      trackingType === "serialized"
        ? `${quantity} serialized ${quantity === 1 ? "unit" : "units"}`
        : `${quantity} ${quantity === 1 ? "kit" : "kits"} (${totalPieces} pieces)`;
    setIsSubmitting(true);
    try {
      await apiClient.acquisitions.create(body);
      setSuccess(`${addedUnits} added for ${modelName}.`);
      setDialogOpen(false);
      resetForm();
      reloadData();
    } catch (submissionError) {
      setError(getErrorMessage(submissionError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="acquisitions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Lab operations</p>
          <h1>Acquisitions</h1>
        </div>
        <button
          className="button primary"
          type="button"
          onClick={openForm}
          disabled={isSubmitting}
        >
          Register new acquisition
        </button>
      </div>

      {success && (
        <p className="acquisition-success" role="status" aria-live="polite">
          {success}
        </p>
      )}

      {loadError && (
        <div className="form-error" role="alert">
          <p>{loadError}</p>
          <button className="button secondary" type="button" onClick={reloadData}>
            Retry
          </button>
        </div>
      )}

      {isLoading && acquisitions.length === 0 ? (
        <div className="empty-state" role="status">
          <h2>Loading acquisitions…</h2>
        </div>
      ) : acquisitions.length === 0 && !loadError ? (
        <div className="empty-state">
          <h2>No acquisitions recorded</h2>
          <p>Register incoming equipment or materials to update inventory.</p>
          <button className="button primary" type="button" onClick={openForm}>
            Register new acquisition
          </button>
        </div>
      ) : acquisitions.length > 0 ? (
        <div className="acquisition-list">
          {acquisitions.map((acquisition, index) => {
            const trackingType = toFormTrackingType(
              acquisition.resourceModel.trackingType,
            );
            return (
              <article
                className="acquisition-card"
                key={`${acquisition.createdAt}-${acquisition.resourceModel.resourceModelId}-${index}`}
              >
                <div className="acquisition-card-header">
                  <div>
                    <p className="request-id">Acquisition</p>
                    <h2>{acquisition.resourceModel.name}</h2>
                  </div>
                  <span className={`tracking-badge ${trackingType}`}>
                    {trackingType}
                  </span>
                </div>
                <div className="acquisition-details">
                  <span>
                    Supplier: <strong>{acquisition.supplier}</strong>
                  </span>
                  <span>
                    Acquired:{" "}
                    <strong>{formatDate(acquisition.acquisitionDate)}</strong>
                  </span>
                  <span>
                    Recorded: <strong>{formatDate(acquisition.createdAt)}</strong>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {dialogOpen && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close acquisition form"
            onClick={closeForm}
            disabled={isSubmitting}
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
                disabled={isSubmitting}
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
                          <option
                            key={model.resourceModelId}
                            value={String(model.resourceModelId)}
                          >
                            {model.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {existingModel && (
                      <div className="selected-model-summary">
                        <span
                          className={`tracking-badge ${toFormTrackingType(existingModel.trackingType)}`}
                        >
                          {toFormTrackingType(existingModel.trackingType)}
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
                      Description <span aria-hidden="true">*</span>
                      <textarea
                        required
                        value={newModel.description ?? ""}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        placeholder="Describe this resource model"
                      />
                    </label>
                    <label className="acquisition-field">
                      Tracking type
                      <select
                        value={newModel.trackingType}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            trackingType: event.target.value as NewResourceModelInput["trackingType"],
                          }))
                        }
                      >
                        <option value="serialized">Serialized units</option>
                        <option value="bulk">Bulk pieces</option>
                      </select>
                    </label>
                    <label className="acquisition-field">
                      Low quantity threshold{" "}
                      <span aria-hidden="true">*</span>
                      <input
                        required
                        type="number"
                        min="0"
                        step="1"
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
                  </div>
                )}
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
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
                    <StockItemsBatchInput
                      trackingType="serialized"
                      serializedRows={serializedRows}
                      bulkKitRows={bulkKitRows}
                      defaultLocation={defaultLocation}
                      existingSerials={
                        stockItems?.[0].map((unit) => unit.serialNumber) ?? []
                      }
                      onSerializedRowsChange={setSerializedRows}
                      onBulkKitRowsChange={setBulkKitRows}
                    />
                  )}

                  {trackingType === "bulk" && (
                    <StockItemsBatchInput
                      trackingType="bulk"
                      serializedRows={serializedRows}
                      bulkKitRows={bulkKitRows}
                      defaultLocation={defaultLocation}
                      existingSerials={
                        stockItems?.[1].flatMap((stock) =>
                          stock.serialNumber ? [stock.serialNumber] : [],
                        ) ?? []
                      }
                      requireBulkSerialNumber
                      onSerializedRowsChange={setSerializedRows}
                      onBulkKitRowsChange={setBulkKitRows}
                    />
                  )}
                </div>

                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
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
                  <button
                    className="button primary"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving…" : "Save acquisition"}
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
