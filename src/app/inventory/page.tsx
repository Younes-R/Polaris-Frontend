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
  type AssignmentRequestWithUnitsResponse,
  type AssignmentUnit,
  type CreateResourceWithStockDto,
  type ResourceEvent,
  type ResourceEventType,
  type SerializedStockState,
  type SerialiazedStock,
  type ItemsResponse,
  type ResourceWithStockResponse,
} from "@/lib/api";
import { useFormatter, useTranslations } from "next-intl";
import { useResourceEventDraft } from "@/hooks/useResourceEventDraft";
import { useAuth } from "../auth-provider";
import { StockItemsBatchInput } from "../stock-items-batch-input";
import type {
  BulkKitRowInput,
  NewResourceModelInput,
  SerializedStockRowInput,
} from "../polaris-types";

type InventoryTab = "stock" | "loans" | "events";
type ActiveLoan = {
  request: AssignmentRequestWithUnitsResponse;
  item: AssignmentRequestWithUnitsResponse["assignmentRequestItems"][number];
  unit: AssignmentUnit;
};
type InventoryDialog =
  | { mode: "return"; loan: ActiveLoan }
  | {
      mode: "event";
      stock: SerialiazedStock;
      resourceModelName: string;
    };
type ReturnChoice = "working_order" | ResourceEventType;
type InventoryEvent = ResourceEvent & {
  serialNumber: string;
  resourceModelName: string;
};
type ResourceCreationNotice =
  | { type: "no-stock"; name: string }
  | { type: "serialized"; name: string; unitCount: number }
  | {
      type: "bulk";
      name: string;
      kitCount: number;
      pieceCount: number;
    };
type CommittedReturnEvent = {
  type: ResourceEventType;
  description?: string;
};

function getAssignmentUnitKey(loan: ActiveLoan) {
  return `${loan.request.ResourceAssignmentRequestId}:${loan.item.AssignmentRequestItemId}:${loan.unit.unitId}`;
}

const emptySerializedRow = (): SerializedStockRowInput => ({
  serialNumber: "",
  location: "",
});

const emptyBulkRow = (): BulkKitRowInput => ({
  serialNumber: "",
  numberOfPieces: 1500,
});

function eventNextState(type: ResourceEventType): SerializedStockState {
  switch (type) {
    case "BREAKDOWN":
      return "OUT_OF_SERVICE";
    case "REPAIR":
      return "IN_SERVICE";
    case "PREVENTIVE_MAINTENANCE":
      return "IN_MAINTENANCE";
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function InventoryPage() {
  const { role, status } = useAuth();
  const t = useTranslations("inventory");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("statuses");
  const format = useFormatter();
  const tRef = useRef(t);
  const [stockResources, setStockResources] = useState<
    ResourceWithStockResponse[]
  >([]);
  const [stockItems, setStockItems] = useState<ItemsResponse | null>(null);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState("");
  const [assignmentRequests, setAssignmentRequests] = useState<
    AssignmentRequestWithUnitsResponse[]
  >([]);
  const [loansLoading, setLoansLoading] = useState(false);
  const [loansError, setLoansError] = useState("");
  const [loanReloadKey, setLoanReloadKey] = useState(0);
  const [eventHistory, setEventHistory] = useState<InventoryEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState("");
  const [eventReloadKey, setEventReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState<InventoryTab>("stock");
  const [dialog, setDialog] = useState<InventoryDialog | null>(null);
  const [resourceFormOpen, setResourceFormOpen] = useState(false);
  const [resourceSubmitting, setResourceSubmitting] = useState(false);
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
  const [resourceSuccess, setResourceSuccess] =
    useState<ResourceCreationNotice | null>(null);
  const [returnChoice, setReturnChoice] =
    useState<ReturnChoice>("working_order");
  const [returnQuantity, setReturnQuantity] = useState(1);
  const [returnEventLogged, setReturnEventLogged] = useState(false);
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [eventType, setEventType] =
    useState<ResourceEventType>("BREAKDOWN");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const committedReturnEvents = useRef(
    new Map<string, CommittedReturnEvent>(),
  );

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const eventStockId =
    dialog?.mode === "event"
      ? dialog.stock.serialiazedStockId
      : dialog?.mode === "return" &&
          returnChoice !== "working_order" &&
          dialog.loan.unit.serializedStockId !== null
        ? dialog.loan.unit.serializedStockId
        : null;
  const eventDraft = useResourceEventDraft(apiClient.flow3, eventStockId);

  const loadStock = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([
        apiClient.resources.listWithStock(signal),
        apiClient.items.list(signal),
      ]),
    [],
  );

  const reloadStock = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [resources, items] = await loadStock(signal);
        if (signal?.aborted) return;
        setStockResources(resources);
        setStockItems(items);
      } catch (requestError) {
        if (!signal?.aborted) {
          setStockError(
            getErrorMessage(requestError, tRef.current("loadError")),
          );
        }
      } finally {
        if (!signal?.aborted) setStockLoading(false);
      }
    },
    [loadStock],
  );

  function refreshStock() {
    setStockLoading(true);
    setStockError("");
    if (activeTab === "events") {
      setEventsLoading(true);
      setEventsError("");
    }
    void reloadStock();
  }

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    const controller = new AbortController();
    loadStock(controller.signal)
      .then(([resources, items]) => {
        if (controller.signal.aborted) return;
        setStockResources(resources);
        setStockItems(items);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setStockError(
            getErrorMessage(requestError, tRef.current("loadError")),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStockLoading(false);
      });
    return () => controller.abort();
  }, [loadStock, role, status]);

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    if (activeTab !== "loans") return;

    const controller = new AbortController();
    apiClient.assignments
      .list({}, controller.signal)
      .then((requests) => {
        if (!controller.signal.aborted) setAssignmentRequests(requests);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setLoansError(
            getErrorMessage(requestError, tRef.current("activeLoansLoadError")),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoansLoading(false);
      });

    return () => controller.abort();
  }, [activeTab, loanReloadKey, role, status]);

  useEffect(() => {
    if (status !== "authenticated" || role !== "ADMIN") return;
    if (activeTab !== "events" || stockItems === null) return;

    const controller = new AbortController();
    Promise.all(
      stockItems[0].map(async (stock) => ({
        stock,
        events: await apiClient.items.listEvents(
          stock.serialiazedStockId,
          controller.signal,
        ),
      })),
    )
      .then((eventGroups) => {
        if (controller.signal.aborted) return;
        const resourceById = new Map(
          stockResources.map((resource) => [
            resource.resourceModelId,
            resource.name,
          ]),
        );
        const rows = eventGroups.flatMap(({ stock, events }) =>
          events.map(
            (resourceEvent): InventoryEvent => ({
              ...resourceEvent,
              serializedStockId: stock.serialiazedStockId,
              serialNumber: stock.serialNumber,
              resourceModelName:
                resourceById.get(stock.resourceModelId) ??
                tRef.current("resourceFallback", {
                  id: stock.resourceModelId,
                }),
            }),
          ),
        )
          .sort((left, right) =>
            (right.createdAt ?? "").localeCompare(left.createdAt ?? ""),
          );
        setEventHistory(rows);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setEventsError(
            getErrorMessage(
              requestError,
              tRef.current("eventHistoryLoadError"),
            ),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setEventsLoading(false);
      });

    return () => controller.abort();
  }, [activeTab, eventReloadKey, role, status, stockItems, stockResources]);

  const activeLoans = assignmentRequests.flatMap((request) =>
    request.assignmentRequestItems.flatMap((item) =>
      item.status !== "APPROVED"
        ? []
        : item.assignmentUnits
            .filter((unit) => unit.returnedQuantity < unit.allocatedQuantity)
            .map((unit) => ({ request, item, unit })),
    ),
  );
  const dialogStock =
    dialog?.mode === "event"
      ? dialog.stock
      : dialog?.mode === "return"
        ? dialog.loan.unit.serialiazedStock
        : null;
  const dialogTitle =
    dialog?.mode === "event"
      ? dialog.stock.serialNumber
      : dialog?.mode === "return" && dialog.loan.item.resourceModel.trackingType === "SERIALIZED"
        ? (dialogStock?.serialNumber ??
          t("unitNumber", { id: dialog.loan.unit.unitId }))
        : dialog?.mode === "return"
          ? t("bulkAllocation")
          : "";
  const resourceSuccessMessage = resourceSuccess
    ? t("resourceCreated", {
          name: resourceSuccess.name,
          summary:
            resourceSuccess.type === "no-stock"
              ? t("withNoStock")
              : resourceSuccess.type === "serialized"
                ? t("serializedStockSummary", {
                    count: resourceSuccess.unitCount,
                    unit: t(
                      resourceSuccess.unitCount === 1
                        ? "unitSingular"
                        : "unitPlural",
                    ),
                  })
                : t("bulkStockSummary", {
                    count: resourceSuccess.kitCount,
                    kit: t(
                      resourceSuccess.kitCount === 1
                        ? "kitSingular"
                        : "kitPlural",
                    ),
                    pieces: resourceSuccess.pieceCount,
                  }),
        })
    : "";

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
    setResourceSuccess(null);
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
      setResourceError(t("nameValidation"));
      return;
    }
    if (!newResource.description?.trim()) {
      setResourceError(t("descriptionValidation"));
      return;
    }
    if (
      newResource.lowQuantityThreshold !== undefined &&
      (!Number.isInteger(newResource.lowQuantityThreshold) ||
        newResource.lowQuantityThreshold < 0)
    ) {
      setResourceError(t("thresholdValidation"));
      return;
    }
    setResourceError("");
    setResourceStep(2);
  }

  async function handleCreateResource() {
    if (resourceStep !== 2 || resourceSubmitting) return;
    setResourceError("");

    if (!newResource.name.trim()) {
      setResourceError(t("nameValidation"));
      return;
    }
    if (!newResource.description?.trim()) {
      setResourceError(t("descriptionValidation"));
      return;
    }
    const lowQuantityThreshold = newResource.lowQuantityThreshold ?? 0;
    if (
      !Number.isInteger(lowQuantityThreshold) ||
      lowQuantityThreshold < 0
    ) {
      setResourceError(t("thresholdValidation"));
      return;
    }

    if (addInitialStock) {
      if (
        !initialStockLocation.trim() ||
        !Number.isInteger(initialStockQuantity) ||
        initialStockQuantity < 1 ||
        (newResource.trackingType === "serialized" &&
          initialSerializedRows.length !== initialStockQuantity) ||
        (newResource.trackingType === "bulk" &&
          initialBulkKitRows.length !== initialStockQuantity)
      ) {
        setResourceError(
          t("stockQuantityValidation"),
        );
        return;
      }
      if (
        newResource.trackingType === "serialized" &&
        initialSerializedRows.some((row) => !row.serialNumber.trim())
      ) {
        setResourceError(t("serialValidation"));
        return;
      }
      if (
        newResource.trackingType === "bulk" &&
        initialBulkKitRows.some(
          (row) =>
            !row.serialNumber?.trim() ||
            !Number.isInteger(row.numberOfPieces) ||
            row.numberOfPieces < 1,
        )
      ) {
        setResourceError(
          t("bulkSerialValidation"),
        );
        return;
      }
    }

    const body = {
      name: newResource.name.trim(),
      description: newResource.description?.trim() ?? "",
      trackingType:
        newResource.trackingType === "serialized" ? "SERIALIZED" : "BULK",
      lowQuantityThreshold,
      ...(addInitialStock
        ? {
            defaultLocation: initialStockLocation.trim(),
            ...(newResource.trackingType === "serialized"
              ? {
                  serializedItems: initialSerializedRows.map((row) => ({
                    serialNumber: row.serialNumber.trim(),
                    location: row.location?.trim() || undefined,
                  })),
                }
              : {
                  bulkKits: initialBulkKitRows.map((row) => ({
                    serialNumber: row.serialNumber?.trim() ?? "",
                    numberOfPieces: row.numberOfPieces,
                  })),
                }),
          }
        : {}),
    } satisfies CreateResourceWithStockDto;
    const creationNotice: ResourceCreationNotice = !addInitialStock
      ? { type: "no-stock", name: body.name }
      : newResource.trackingType === "serialized"
        ? {
            type: "serialized",
            name: body.name,
            unitCount: initialStockQuantity,
          }
        : {
            type: "bulk",
            name: body.name,
            kitCount: initialStockQuantity,
            pieceCount: initialBulkKitRows.reduce(
              (total, row) => total + row.numberOfPieces,
              0,
            ),
          };
    setResourceSubmitting(true);
    try {
      await apiClient.resources.createWithStock(body);
      setResourceSuccess(creationNotice);
      setResourceFormOpen(false);
      resetResourceForm();
      refreshStock();
    } catch (requestError) {
      setResourceError(
        getErrorMessage(
          requestError,
          t("resourceSaveError"),
        ),
      );
    } finally {
      setResourceSubmitting(false);
    }
  }

  function openReturnDialog(loan: ActiveLoan) {
    const committedEvent = committedReturnEvents.current.get(
      getAssignmentUnitKey(loan),
    );
    setDialog({ mode: "return", loan });
    setReturnChoice(committedEvent?.type ?? "working_order");
    setReturnQuantity(
      Math.max(
        1,
        loan.unit.allocatedQuantity - loan.unit.returnedQuantity,
      ),
    );
    setReturnEventLogged(committedEvent !== undefined);
    setDescription(committedEvent?.description ?? "");
    setError("");
  }

  function openEventDialog(
    stock: SerialiazedStock,
    resourceModelName: string,
  ) {
    setDialog({ mode: "event", stock, resourceModelName });
    setEventType("BREAKDOWN");
    setDescription("");
    setError("");
  }

  function closeDialog(discardEventDraft = true) {
    if (discardEventDraft) eventDraft.resetDraft();
    setDialog(null);
    setReturnEventLogged(false);
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || returnSubmitting || eventDraft.isSubmitting) return;

    setError("");
    if (dialog.mode === "event") {
      try {
        await eventDraft.submitEvent({
          type: eventType,
          description: description.trim() || undefined,
          nextState: eventNextState(eventType),
        });
        setEventReloadKey((current) => current + 1);
        refreshStock();
        closeDialog(false);
      } catch (submissionError) {
        setEventReloadKey((current) => current + 1);
        refreshStock();
        setError(
          getErrorMessage(
            submissionError,
            t("eventSaveError"),
          ),
        );
      }
      return;
    }

    const { request, item, unit } = dialog.loan;
    const trackingType = item.resourceModel.trackingType;
    const remainingQuantity = unit.allocatedQuantity - unit.returnedQuantity;
    setReturnSubmitting(true);
    try {
      if (trackingType === "SERIALIZED") {
        const state =
          returnChoice === "working_order"
            ? "IN_SERVICE"
            : eventNextState(returnChoice);

        if (returnChoice !== "working_order" && !returnEventLogged) {
          if (unit.serializedStockId === null) {
            throw new Error(
              t("unitStockReferenceError"),
            );
          }
          await eventDraft.submitEvent({
            type: returnChoice,
            description: description.trim() || undefined,
            nextState: state,
          });
          committedReturnEvents.current.set(getAssignmentUnitKey(dialog.loan), {
            type: returnChoice,
            description: description.trim() || undefined,
          });
          setReturnEventLogged(true);
          setEventReloadKey((current) => current + 1);
        }

        await apiClient.flow3.returnSerializedUnit(
          request.ResourceAssignmentRequestId,
          item.AssignmentRequestItemId,
          unit.unitId,
          { state },
        );
      } else {
        if (
          !Number.isInteger(returnQuantity) ||
          returnQuantity < 1 ||
          returnQuantity > remainingQuantity
        ) {
          setError(
            t("quantityRangeError", { quantity: remainingQuantity }),
          );
          return;
        }
        await apiClient.flow3.returnBulkUnit(
          request.ResourceAssignmentRequestId,
          item.AssignmentRequestItemId,
          unit.unitId,
          { quantityToReturn: returnQuantity },
        );
      }

      committedReturnEvents.current.delete(getAssignmentUnitKey(dialog.loan));
      setLoansLoading(true);
      setLoanReloadKey((current) => current + 1);
      refreshStock();
      closeDialog(false);
    } catch (submissionError) {
      setError(
        getErrorMessage(submissionError, t("returnError")),
      );
      setLoansLoading(true);
      setLoanReloadKey((current) => current + 1);
      setEventReloadKey((current) => current + 1);
      refreshStock();
    } finally {
      setReturnSubmitting(false);
    }
  }

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
        <button className="button primary" type="button" onClick={openResourceForm}>
          {t("addResource")}
        </button>
      </div>

      {resourceSuccessMessage && (
        <p className="acquisition-success" role="status" aria-live="polite">
          {resourceSuccessMessage}
        </p>
      )}

      <div className="inventory-tabs" role="tablist" aria-label={t("views")}>
        <button
          id="stock-tab"
          className={activeTab === "stock" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "stock"}
          aria-controls="stock-panel"
          onClick={() => setActiveTab("stock")}
        >
          {t("stockTab")}
        </button>
        <button
          id="loans-tab"
          className={activeTab === "loans" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "loans"}
          aria-controls="loans-panel"
          onClick={() => {
            setLoansLoading(true);
            setLoansError("");
            setActiveTab("loans");
          }}
        >
          {t("loansTab")}
          <span className="count-badge">{activeLoans.length}</span>
        </button>
        <button
          id="events-tab"
          className={activeTab === "events" ? "inventory-tab active" : "inventory-tab"}
          type="button"
          role="tab"
          aria-selected={activeTab === "events"}
          aria-controls="events-panel"
          onClick={() => {
            setEventsLoading(true);
            setEventsError("");
            setActiveTab("events");
          }}
        >
          {t("eventsTab")}
          <span className="count-badge">{eventHistory.length}</span>
        </button>
      </div>

      {activeTab === "stock" && (
        <section
          className="inventory-grid"
          id="stock-panel"
          role="tabpanel"
          aria-labelledby="stock-tab"
        >
          {stockLoading ? (
            <div className="empty-state">
              <h2>{t("loading")}</h2>
            </div>
          ) : stockError ? (
            <p className="form-error" role="alert">
              {stockError}
            </p>
          ) : (
            stockResources.map((resource) => {
              if (resource.trackingType === "SERIALIZED") {
                const units = (stockItems?.[0] ?? []).filter(
                  (unit) => unit.resourceModelId === resource.resourceModelId,
                );
                const available = resource.stock.availableUnits;

                return (
                  <article
                    className="inventory-card"
                    key={resource.resourceModelId}
                  >
                    <div className="inventory-card-header">
                      <div>
                        <span className="tracking-badge serialized">
                          {t("serialized")}
                        </span>
                        <h2>{resource.name}</h2>
                      </div>
                      <strong>{t("available", { count: available })}</strong>
                    </div>
                    {resource.stock.isLowStock && (
                      <div className="low-stock inventory-low">
                        {t("lowStockSerialized", {
                          threshold: resource.lowQuantityThreshold,
                        })}
                      </div>
                    )}
                    {units.length === 0 ? (
                      <p className="inventory-empty">{t("noTrackedUnits")}</p>
                    ) : (
                      <div className="unit-list">
                        {units.map((unit) => (
                          <div
                            className="unit-row"
                            key={unit.serialiazedStockId}
                          >
                            <div>
                              <strong>{unit.serialNumber}</strong>
                              <span>{unit.location}</span>
                            </div>
                            <div className="unit-statuses">
                              <span
                                className={`unit-state ${unit.state.toLowerCase()}`}
                              >
                                {tStatus(
                                  unit.state === "IN_SERVICE"
                                    ? "inService"
                                    : unit.state === "OUT_OF_SERVICE"
                                      ? "outOfService"
                                      : "inMaintenance",
                                )}
                              </span>
                              <span
                                className={
                                  unit.isAssigned
                                    ? "assignment-state assigned"
                                    : "assignment-state"
                                }
                              >
                                {unit.isAssigned
                                  ? tStatus("assigned")
                                  : tStatus("available")}
                              </span>
                              <button
                                className="button secondary"
                                type="button"
                                onClick={() =>
                                  openEventDialog(unit, resource.name)
                                }
                              >
                                {t("logEvent")}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              }

              const stocks = (stockItems?.[1] ?? []).filter(
                (entry) => entry.resourceModelId === resource.resourceModelId,
              );
              const totalQuantity = resource.stock.totalQuantity;

              return (
                <article
                  className="inventory-card"
                  key={resource.resourceModelId}
                >
                  <div className="inventory-card-header">
                    <div>
                      <span className="tracking-badge bulk">
                        {t("bulkPieces")}
                      </span>
                      <h2>{resource.name}</h2>
                    </div>
                    <div className="bulk-total">
                      <strong>{totalQuantity}</strong>
                      <span>{t("pieces")}</span>
                    </div>
                  </div>
                  {resource.stock.isLowStock && (
                    <div className="low-stock inventory-low">
                      {t("lowStockBulk", {
                        threshold: resource.lowQuantityThreshold,
                      })}
                    </div>
                  )}
                  {stocks.length === 0 ? (
                    <p className="inventory-empty">{t("noTrackedStock")}</p>
                  ) : (
                    <div className="bulk-stock-list">
                      {stocks.map((stock) => (
                        <div
                          className="bulk-stock-row"
                          key={stock.bulkStockId}
                        >
                          <div>
                            <span>{stock.location}</span>
                            {stock.serialNumber && (
                              <small>
                                {t("tag", { tag: stock.serialNumber })}
                              </small>
                            )}
                          </div>
                          <strong>
                            {t("pieceQuantity", { count: stock.quantity })}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {activeTab === "loans" && (
        <section
          className="loan-list"
          id="loans-panel"
          role="tabpanel"
          aria-labelledby="loans-tab"
        >
          {loansLoading ? (
            <div className="empty-state">
              <h2>{t("loadingLoans")}</h2>
            </div>
          ) : loansError ? (
            <p className="form-error" role="alert">
              {loansError}
            </p>
          ) : activeLoans.length === 0 ? (
            <div className="empty-state">
              <h2>{t("noActiveLoans")}</h2>
              <p>{t("noActiveLoansHint")}</p>
            </div>
          ) : (
            activeLoans.map(({ request, item, unit }) => {
              const remainingQuantity =
                unit.allocatedQuantity - unit.returnedQuantity;
              const serializedStock = unit.serialiazedStock;
              return (
                <article
                  className="loan-card"
                  key={`${request.ResourceAssignmentRequestId}-${item.AssignmentRequestItemId}-${unit.unitId}`}
                >
                  <div className="loan-card-main">
                    <div>
                      <p className="eyebrow">{item.resourceModel.name}</p>
                      <h2>
                        {serializedStock?.serialNumber ??
                          t("assignmentUnit", { id: unit.unitId })}
                      </h2>
                      <p>
                        {serializedStock?.location ?? request.location}
                      </p>
                      <p>
                        {remainingQuantity}{" "}
                        {item.resourceModel.trackingType === "BULK"
                          ? t("piecesRemaining")
                          : t("unitRemaining")}
                      </p>
                    </div>
                    <button
                      className="button primary"
                      type="button"
                      onClick={() =>
                        openReturnDialog({ request, item, unit })
                      }
                    >
                      {t("recordReturn")}
                    </button>
                  </div>
                  <div className="loan-meta">
                    <span>
                      {t("request", {
                        id: request.ResourceAssignmentRequestId,
                      })}
                    </span>
                    <span>
                      {t("borrower", { id: request.userId })}
                    </span>
                    {request.returnDate && (
                      <span>
                        {t("due", {
                          date: format.dateTime(new Date(request.returnDate), {
                            dateStyle: "medium",
                          }),
                        })}
                      </span>
                    )}
                    <span>{t("purpose", { purpose: request.purpose })}</span>
                  </div>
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
          {eventsLoading && !stockError ? (
            <div className="empty-state">
              <h2>{t("loadingEvents")}</h2>
            </div>
          ) : eventsError || stockError ? (
            <p className="form-error" role="alert">
              {eventsError || stockError}
            </p>
          ) : eventHistory.length === 0 ? (
            <div className="empty-state">
              <h2>{t("noEvents")}</h2>
              <p>{t("noEventsHint")}</p>
            </div>
          ) : (
            eventHistory.map((event, index) => (
              <article
                className="event-card"
                key={`${event.serializedStockId}-${event.eventId ?? event.idempotencyKey ?? event.createdAt ?? index}`}
              >
                <div className="event-card-heading">
                  <div>
                    <p className="eyebrow">{event.resourceModelName}</p>
                    <h2>
                      {t(
                        event.type === "BREAKDOWN"
                          ? "breakdown"
                          : event.type === "REPAIR"
                            ? "repair"
                            : "preventiveMaintenance",
                      )}
                    </h2>
                  </div>
                  <time dateTime={event.createdAt}>
                    {event.createdAt
                      ? format.dateTime(new Date(event.createdAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : t("dateUnavailable")}
                  </time>
                </div>
                <div className="event-meta">
                  <span>{t("unit", { serialNumber: event.serialNumber })}</span>
                  <span>
                    {t("loggedBy", {
                      user:
                        event.userId === undefined
                          ? t("unknown")
                          : t("user", { id: event.userId }),
                    })}
                  </span>
                </div>
                {event.description && (
                  <p className="event-description">{event.description}</p>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {dialog && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label={t("closeEquipmentAction")}
            onClick={() => closeDialog()}
            disabled={returnSubmitting || eventDraft.isSubmitting}
          />
          <aside
            className="bundle-sheet inventory-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-dialog-title"
          >
            <div className="sheet-header">
              <div>
                <p className="eyebrow">{dialogTitle}</p>
                <h2 id="inventory-dialog-title">
                  {dialog.mode === "return"
                    ? t("processReturn")
                    : t("logEquipmentEvent")}
                </h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label={tCommon("close")}
                onClick={() => closeDialog()}
                disabled={returnSubmitting || eventDraft.isSubmitting}
              >
                x
              </button>
            </div>
            <form className="inventory-dialog-form" onSubmit={handleSubmit}>
              <p className="inventory-dialog-location">
                {dialog.mode === "event"
                  ? dialog.resourceModelName
                  : dialog.loan.item.resourceModel.name}
                {" · "}
                {dialogStock?.location ??
                  (dialog.mode === "return"
                    ? dialog.loan.request.location
                    : "")}
              </p>
              {dialog.mode === "return" &&
              dialog.loan.item.resourceModel.trackingType === "BULK" ? (
                <label>
                  {t("piecesToReturn")}
                  <input
                    type="number"
                    min={1}
                    max={
                      dialog.loan.unit.allocatedQuantity -
                      dialog.loan.unit.returnedQuantity
                    }
                    step={1}
                    value={returnQuantity}
                    onChange={(changeEvent) =>
                      setReturnQuantity(Number(changeEvent.target.value))
                    }
                    disabled={returnSubmitting}
                  />
                </label>
              ) : dialog.mode === "return" ? (
                <label>
                  {t("returnCondition")}
                  <select
                    value={returnChoice}
                    onChange={(changeEvent) =>
                      setReturnChoice(changeEvent.target.value as ReturnChoice)
                    }
                    disabled={
                      eventDraft.error !== null ||
                      eventDraft.isSubmitting ||
                      returnSubmitting ||
                      returnEventLogged
                    }
                  >
                    <option value="working_order">{t("workingOrder")}</option>
                    <option value="BREAKDOWN">{t("breakdown")}</option>
                    <option value="REPAIR">{t("repairCompleted")}</option>
                    <option value="PREVENTIVE_MAINTENANCE">
                      {t("preventiveMaintenance")}
                    </option>
                  </select>
                </label>
              ) : (
                <label>
                  {t("eventType")}
                  <select
                    value={eventType}
                    onChange={(changeEvent) =>
                      setEventType(changeEvent.target.value as ResourceEventType)
                    }
                    disabled={
                      eventDraft.error !== null || eventDraft.isSubmitting
                    }
                  >
                    <option value="BREAKDOWN">{t("breakdown")}</option>
                    <option value="REPAIR">{t("repair")}</option>
                    <option value="PREVENTIVE_MAINTENANCE">
                      {t("preventiveMaintenance")}
                    </option>
                  </select>
                </label>
              )}
              {(dialog.mode === "event" ||
                (dialog.mode === "return" &&
                  dialog.loan.item.resourceModel.trackingType ===
                    "SERIALIZED" &&
                  returnChoice !== "working_order")) && (
                <label>
                  {t("description")}{" "}
                  <span className="optional-label">{t("optional")}</span>
                  <textarea
                    value={description}
                    onChange={(changeEvent) =>
                      setDescription(changeEvent.target.value)
                    }
                    placeholder={t("eventDescriptionPlaceholder")}
                    disabled={
                      eventDraft.error !== null ||
                      eventDraft.isSubmitting ||
                      returnSubmitting ||
                      returnEventLogged
                    }
                  />
                </label>
              )}
              {dialog.mode === "return" && returnEventLogged && (
                <p className="inventory-empty" role="status">
                  The event is already recorded. Retrying will only retry the
                  return.
                </p>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              {eventDraft.error !== null && (
                <div className="form-error" role="alert">
                  <p>
                    {getErrorMessage(
                      eventDraft.error,
                      t("eventSubmissionError"),
                    )}
                  </p>
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() => {
                      eventDraft.resetDraft();
                      setReturnEventLogged(false);
                      setError("");
                    }}
                  >
                    {t("discardEvent")}
                  </button>
                </div>
              )}
              <div className="inventory-dialog-actions">
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => closeDialog()}
                  disabled={returnSubmitting || eventDraft.isSubmitting}
                >
                  {tCommon("cancel")}
                </button>
                <button
                  className="button primary"
                  type="submit"
                  disabled={returnSubmitting || eventDraft.isSubmitting}
                >
                  {returnSubmitting
                    ? t("processing")
                    : eventDraft.isSubmitting
                      ? t("savingEvent")
                      : dialog.mode === "return"
                        ? t("confirmReturn")
                        : eventDraft.error !== null
                          ? t("retryEvent")
                          : t("saveEvent")}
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
            aria-label={t("closeNewResource")}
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
                <p className="eyebrow">
                  {t("stepOfTwo", { step: resourceStep })}
                </p>
                <h2 id="new-resource-dialog-title">{t("newResourceTitle")}</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label={tCommon("close")}
                onClick={closeResourceForm}
              >
                x
              </button>
            </div>

            <div className="acquisition-form">
              <div
                className="wizard-progress resource-wizard-progress"
                aria-label={t("stepOfTwo", { step: resourceStep })}
              >
                <span className={resourceStep === 1 ? "current" : ""}>
                  {t("resourceDetails")}
                </span>
                <span className={resourceStep === 2 ? "current" : ""}>
                  {t("initialStock")}
                </span>
              </div>

              {resourceStep === 1 ? (
                <div className="acquisition-form-fields">
                  <label className="acquisition-field">
                    {t("resourceName")} <span aria-hidden="true">*</span>
                    <input
                      required
                      value={newResource.name}
                      onChange={(event) =>
                        setNewResource((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      placeholder={t("resourceNamePlaceholder")}
                    />
                  </label>
                  <label className="acquisition-field">
                    {t("resourceDescription")}{" "}
                    <span aria-hidden="true">*</span>
                    <textarea
                      required
                      value={newResource.description ?? ""}
                      onChange={(event) =>
                        setNewResource((current) => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      placeholder={t("resourceDescriptionPlaceholder")}
                    />
                  </label>
                  <label className="acquisition-field">
                    {t("imageUrl")}{" "}
                    <span className="optional-label">{t("optional")}</span>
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
                      {tCommon("trackingType")}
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
                        <option value="serialized">{t("serializedUnits")}</option>
                        <option value="bulk">{t("bulkPiecesOption")}</option>
                      </select>
                    </label>
                    <label className="acquisition-field">
                      {t("lowStockThreshold")}{" "}
                      <span className="optional-label">{t("optional")}</span>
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
                    {t("addInitialStock")}
                  </label>
                  {addInitialStock && (
                    <>
                      <div className="acquisition-form-fields">
                        <label className="acquisition-field">
                          {tCommon("defaultLocation")}{" "}
                          <span aria-hidden="true">*</span>
                          <input
                            required
                            value={initialStockLocation}
                            onChange={(event) =>
                              setInitialStockLocation(event.target.value)
                            }
                            placeholder={t("locationPlaceholder")}
                          />
                        </label>
                        <label className="acquisition-field quantity-field">
                          {newResource.trackingType === "bulk"
                            ? t("numberOfKits")
                            : t("numberOfUnits")}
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
                            ? (stockItems?.[0] ?? []).map(
                                (unit) => unit.serialNumber,
                              )
                            : (stockItems?.[1] ?? []).flatMap((stock) =>
                                stock.serialNumber
                                  ? [stock.serialNumber]
                                  : [],
                              )
                        }
                        requireBulkSerialNumber
                        onSerializedRowsChange={setInitialSerializedRows}
                        onBulkKitRowsChange={setInitialBulkKitRows}
                      />
                    </>
                  )}
                  {!addInitialStock && (
                    <p className="inventory-empty">
                      {t("zeroStock")}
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
                      {tCommon("cancel")}
                    </button>
                    <button
                      className="button primary"
                      type="button"
                      onClick={continueToInitialStock}
                    >
                      {tCommon("continue")}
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
                      {tCommon("back")}
                    </button>
                    <button
                      className="button primary"
                      type="button"
                      onClick={handleCreateResource}
                      disabled={resourceSubmitting}
                    >
                      {resourceSubmitting ? t("creating") : t("createResource")}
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
