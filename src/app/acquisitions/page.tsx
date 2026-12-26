"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  apiClient,
  type AcquisitionResponse,
  type CreateAcquisitionDto,
  type ItemsResponse,
  type ResourceWithStockResponse,
  type TrackingType as ApiTrackingType,
} from "@/lib/api";
import { useFormatter, useTranslations } from "next-intl";
import { useAuth } from "../auth-provider";
import { StockItemsBatchInput } from "../stock-items-batch-input";
import type {
  BulkKitRowInput,
  NewResourceModelInput,
  SerializedStockRowInput,
} from "../polaris-types";

type ModelMode = "existing" | "new";
type AcquisitionSuccessNotice =
  | { type: "serialized"; name: string; unitCount: number }
  | { type: "bulk"; name: string; kitCount: number; pieceCount: number };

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

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error
    ? error.message
    : fallback;
}

export default function AcquisitionsPage() {
  const { role, status } = useAuth();
  const t = useTranslations("acquisitions");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const tRef = useRef(t);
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
  const [success, setSuccess] = useState<AcquisitionSuccessNotice | null>(null);

  const existingModel = resourceModels.find(
    (model) => String(model.resourceModelId) === resourceModelId,
  );
  const trackingType =
    modelMode === "existing"
      ? existingModel
        ? toFormTrackingType(existingModel.trackingType)
        : undefined
      : newModel.trackingType;
  const formatDate = (dateValue: string) => {
    const date = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
        ? `${dateValue}T00:00:00`
        : dateValue,
    );
    return Number.isNaN(date.getTime())
      ? dateValue
      : format.dateTime(date, { dateStyle: "medium" });
  };
  const successMessage = success
    ? success.type === "serialized"
      ? t("createdSerialized", {
          count: success.unitCount,
          units: tCommon("units", { count: success.unitCount }),
          name: success.name,
        })
      : t("createdBulk", {
          count: success.kitCount,
          pieces: success.pieceCount,
          name: success.name,
        })
    : "";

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
    tRef.current = t;
  }, [t]);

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
          setLoadError(
            getErrorMessage(requestError, tRef.current("loadError")),
          );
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
    setSuccess(null);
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
      setError(t("chooseModel"));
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
          t("newModelValidation"),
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
      setError(t("selectOrCreateModel"));
      return;
    }
    if (
      !supplier.trim() ||
      !acquisitionDate ||
      !defaultLocation.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      setError(t("requiredFields"));
      return;
    }
    if (
      trackingType === "serialized" &&
      (serializedRows.length !== quantity ||
        serializedRows.some((row) => !row.serialNumber.trim()))
    ) {
      setError(t("serialValidation"));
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
        t("bulkSerialValidation"),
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
        setError(t("validModel"));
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
        setError(t("thresholdValidation"));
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
        ? existingModel?.name ?? tCommon("resourceModel")
        : newModel.name.trim();
    const totalPieces = bulkKitRows.reduce(
      (total, row) => total + row.numberOfPieces,
      0,
    );
    setIsSubmitting(true);
    try {
      await apiClient.acquisitions.create(body);
      setSuccess(
        trackingType === "serialized"
          ? { type: "serialized", name: modelName, unitCount: quantity }
          : {
              type: "bulk",
              name: modelName,
              kitCount: quantity,
              pieceCount: totalPieces,
            },
      );
      setDialogOpen(false);
      resetForm();
      reloadData();
    } catch (submissionError) {
      setError(getErrorMessage(submissionError, t("loadError")));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="acquisitions-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
        <button
          className="button primary"
          type="button"
          onClick={openForm}
          disabled={isSubmitting}
        >
          {t("registerNew")}
        </button>
      </div>

      {successMessage && (
        <p className="acquisition-success" role="status" aria-live="polite">
          {successMessage}
        </p>
      )}

      {loadError && (
        <div className="form-error" role="alert">
          <p>{loadError}</p>
          <button className="button secondary" type="button" onClick={reloadData}>
            {t("retry")}
          </button>
        </div>
      )}

      {isLoading && acquisitions.length === 0 ? (
        <div className="empty-state" role="status">
          <h2>{t("loading")}</h2>
        </div>
      ) : acquisitions.length === 0 && !loadError ? (
        <div className="empty-state">
          <h2>{t("emptyTitle")}</h2>
          <p>{t("emptyHint")}</p>
          <button className="button primary" type="button" onClick={openForm}>
            {t("registerNew")}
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
                    <p className="request-id">{t("cardLabel")}</p>
                    <h2>{acquisition.resourceModel.name}</h2>
                  </div>
                  <span className={`tracking-badge ${trackingType}`}>
                    {trackingType === "serialized"
                      ? t("serializedUnits")
                      : t("bulkPieces")}
                  </span>
                </div>
                <div className="acquisition-details">
                  <span>
                    {t("supplier")}: <strong>{acquisition.supplier}</strong>
                  </span>
                  <span>
                    {t("acquired")}:{" "}
                    <strong>{formatDate(acquisition.acquisitionDate)}</strong>
                  </span>
                  <span>
                    {t("recorded")}:{" "}
                    <strong>{formatDate(acquisition.createdAt)}</strong>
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
            aria-label={t("closeForm")}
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
                <p className="eyebrow">
                  {t("stepOfThree", { step })}
                </p>
                <h2 id="acquisition-dialog-title">{t("registerTitle")}</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label={tCommon("close")}
                onClick={closeForm}
                disabled={isSubmitting}
              >
                x
              </button>
            </div>

            {step === 1 && (
              <div className="acquisition-form">
                <div className="wizard-progress" aria-label={t("stepOneAria")}>
                  <span className="current">{t("modelSource")}</span>
                  <span>{t("resourceModelStep")}</span>
                  <span>{t("acquisitionDetailsStep")}</span>
                </div>
                <fieldset className="model-mode-options">
                  <legend>{t("whatAcquiring")}</legend>
                  <label>
                    <input
                      type="radio"
                      name="model-mode"
                      checked={modelMode === "existing"}
                      onChange={() => setModelMode("existing")}
                    />
                    {t("existingModel")}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="model-mode"
                      checked={modelMode === "new"}
                      onChange={() => setModelMode("new")}
                    />
                    {t("createNewModel")}
                  </label>
                </fieldset>
                {error && <p className="form-error">{error}</p>}
                <div className="acquisition-form-actions">
                  <button
                    className="button secondary"
                    type="button"
                    onClick={closeForm}
                  >
                    {t("cancel")}
                  </button>
                  <button
                    className="button primary"
                    type="button"
                    onClick={goToStepTwo}
                  >
                    {t("continue")}
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="acquisition-form">
                <div className="wizard-progress" aria-label={t("stepTwoAria")}>
                  <span>{t("modelSource")}</span>
                  <span className="current">{t("resourceModelStep")}</span>
                  <span>{t("acquisitionDetailsStep")}</span>
                </div>
                {modelMode === "existing" ? (
                  <>
                    <label className="acquisition-field">
                      {t("resourceModel")}
                      <select
                        value={resourceModelId}
                        onChange={(event) =>
                          setResourceModelId(event.target.value)
                        }
                      >
                        <option value="">{t("selectModel")}</option>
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
                          {toFormTrackingType(existingModel.trackingType) ===
                          "serialized"
                            ? t("serializedUnits")
                            : t("bulkPieces")}
                        </span>
                        <p>{existingModel.description}</p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="acquisition-form-fields">
                    <label className="acquisition-field">
                      {t("name")} <span aria-hidden="true">*</span>
                      <input
                        required
                        value={newModel.name}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                        placeholder={t("namePlaceholder")}
                      />
                    </label>
                    <label className="acquisition-field">
                      {t("description")} <span aria-hidden="true">*</span>
                      <textarea
                        required
                        value={newModel.description ?? ""}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        placeholder={t("descriptionPlaceholder")}
                      />
                    </label>
                    <label className="acquisition-field">
                      {t("trackingType")}
                      <select
                        value={newModel.trackingType}
                        onChange={(event) =>
                          setNewModel((current) => ({
                            ...current,
                            trackingType: event.target.value as NewResourceModelInput["trackingType"],
                          }))
                        }
                      >
                        <option value="serialized">{t("serializedUnits")}</option>
                        <option value="bulk">{t("bulkPieces")}</option>
                      </select>
                    </label>
                    <label className="acquisition-field">
                      {t("threshold")}{" "}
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
                    {t("back")}
                  </button>
                  <button
                    className="button primary"
                    type="button"
                    onClick={goToStepThree}
                  >
                    {t("continue")}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <form className="acquisition-form" onSubmit={handleSave}>
                <div className="wizard-progress" aria-label={t("stepThreeAria")}>
                  <span>{t("modelSource")}</span>
                  <span>{t("resourceModelStep")}</span>
                  <span className="current">{t("acquisitionDetailsStep")}</span>
                </div>
                <div className="selected-model-summary">
                  <strong>
                    {modelMode === "existing"
                      ? existingModel?.name
                      : newModel.name || t("newResourceModel")}
                  </strong>
                  <span className={`tracking-badge ${trackingType ?? ""}`}>
                    {trackingType
                      ? trackingType === "serialized"
                        ? t("serializedUnits")
                        : t("bulkPieces")
                      : t("selectTracking")}
                  </span>
                </div>
                <div className="acquisition-form-fields">
                  <label className="acquisition-field">
                    {t("supplierRequired")} <span aria-hidden="true">*</span>
                    <input
                      required
                      value={supplier}
                      onChange={(event) => setSupplier(event.target.value)}
                    />
                  </label>
                  <div className="acquisition-inline-fields">
                    <label className="acquisition-field">
                      {t("acquisitionDate")} <span aria-hidden="true">*</span>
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
                      {t("defaultLocation")} <span aria-hidden="true">*</span>
                      <input
                        required
                        value={defaultLocation}
                        onChange={(event) =>
                          setDefaultLocation(event.target.value)
                        }
                        placeholder={t("locationPlaceholder")}
                      />
                    </label>
                  </div>
                  <label className="acquisition-field quantity-field">
                    {trackingType === "bulk"
                      ? t("numberOfKits")
                      : t("numberOfUnits")}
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
                    {t("back")}
                  </button>
                  <button
                    className="button primary"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? t("saving") : t("saveAcquisition")}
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
