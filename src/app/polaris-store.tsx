"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  Acquisition,
  AcquisitionFormState,
  AssignmentRequest,
  AssignmentRequestItem,
  BulkStock,
  DraftBundleItem,
  InitialStockInput,
  NewResourceModelInput,
  ResourceModel,
  ResourceEvent,
  ResourceEventType,
  SerializedUnit,
} from "./polaris-types";

export const resources: ResourceModel[] = [
  {
    id: "arduino-uno",
    name: "Arduino Uno R3",
    description: "Microcontroller board for embedded systems projects.",
    trackingType: "serialized",
    availableCount: 18,
  },
  {
    id: "raspberry-pi",
    name: "Raspberry Pi 4",
    description: "Single-board computer for robotics and computing projects.",
    trackingType: "serialized",
    availableCount: 6,
  },
  {
    id: "resistor-kit",
    name: "1500-piece Resistor Kit",
    description: "Assorted resistor values for circuit prototyping.",
    trackingType: "bulk",
    lowQuantityThreshold: 300,
    availableCount: 3000,
  },
  {
    id: "jumper-wires",
    name: "Jumper Wire Set",
    description: "Male-to-male jumper wires for breadboard experiments.",
    trackingType: "bulk",
    lowQuantityThreshold: 100,
    availableCount: 850,
  },
  {
    id: "breadboard",
    name: "Solderless Breadboard",
    description: "Reusable 830-point breadboard for circuit assembly.",
    trackingType: "serialized",
    availableCount: 24,
  },
  {
    id: "multimeter",
    name: "Digital Multimeter",
    description: "Portable meter for voltage, current, and resistance measurements.",
    trackingType: "serialized",
    availableCount: 9,
  },
];

export const serializedUnitsSeed: SerializedUnit[] = [
  { id: "unit-ard-1", resourceModelId: "arduino-uno", serialNumber: "SN-ARD-012", location: "Lab B / Cabinet 2", state: "in_service", isAssigned: false },
  { id: "unit-ard-2", resourceModelId: "arduino-uno", serialNumber: "SN-ARD-013", location: "Lab B / Cabinet 2", state: "in_service", isAssigned: false },
  { id: "unit-ard-3", resourceModelId: "arduino-uno", serialNumber: "SN-ARD-014", location: "Lab B / Cabinet 2", state: "in_maintenance", isAssigned: false },
  { id: "unit-pi-1", resourceModelId: "raspberry-pi", serialNumber: "SN-RPI-004", location: "Lab A / Rack 1", state: "in_service", isAssigned: false },
  { id: "unit-pi-2", resourceModelId: "raspberry-pi", serialNumber: "SN-RPI-005", location: "Lab A / Rack 1", state: "in_service", isAssigned: false },
  { id: "unit-bb-1", resourceModelId: "breadboard", serialNumber: "SN-BRD-021", location: "Lab 204 / Drawer 1", state: "in_service", isAssigned: false },
  { id: "unit-bb-2", resourceModelId: "breadboard", serialNumber: "SN-BRD-022", location: "Lab 204 / Drawer 1", state: "in_service", isAssigned: false },
  { id: "unit-bb-3", resourceModelId: "breadboard", serialNumber: "SN-BRD-023", location: "Lab 204 / Drawer 1", state: "in_service", isAssigned: true },
  { id: "unit-mm-1", resourceModelId: "multimeter", serialNumber: "SN-MM-008", location: "Lab C / Cabinet 4", state: "out_of_service", isAssigned: false },
];

export const bulkStocksSeed: BulkStock[] = [
  { id: "bulk-resistor", resourceModelId: "resistor-kit", location: "Storeroom / Bin A3", quantity: 3000, lowQuantityThreshold: 300 },
  { id: "bulk-wires", resourceModelId: "jumper-wires", location: "Storeroom / Bin B1", quantity: 850, lowQuantityThreshold: 100 },
];

function stateForEvent(type: ResourceEventType): SerializedUnit["state"] {
  if (type === "breakdown") return "out_of_service";
  if (type === "preventive_maintenance") return "in_maintenance";
  return "in_service";
}

const initialRequests: AssignmentRequest[] = [
  {
    id: "REQ-2026-0042",
    userId: "current-user",
    status: "approved",
    purpose: "Embedded systems lab exercise",
    location: "Lab 204",
    neededByDate: "2026-12-02",
    returnDate: "2026-12-09",
    createdAt: "2026-11-24T14:30:00.000Z",
    items: [
      {
        id: "REQ-2026-0042-1",
        resourceModelId: "breadboard",
        resourceModelName: "Solderless Breadboard",
        trackingType: "serialized",
        requestedQuantity: 1,
        itemStatus: "approved",
        approvedQuantity: 1,
        assignedUnitIds: ["unit-bb-3"],
      },
    ],
    requesterName: "Maya Chen",
    requesterEmail: "maya.chen@university.edu",
  },
  {
    id: "REQ-2026-0043",
    userId: "student-omar",
    status: "pending",
    purpose: "Arduino sensor prototype",
    location: "Lab B",
    neededByDate: "2026-12-01",
    returnDate: "2026-12-15",
    createdAt: "2026-11-28T09:15:00.000Z",
    requesterName: "Omar Haddad",
    requesterEmail: "omar.haddad@university.edu",
    items: [
      { id: "REQ-2026-0043-1", resourceModelId: "arduino-uno", resourceModelName: "Arduino Uno R3", trackingType: "serialized", requestedQuantity: 2, itemStatus: "pending" },
      { id: "REQ-2026-0043-2", resourceModelId: "resistor-kit", resourceModelName: "1500-piece Resistor Kit", trackingType: "bulk", requestedQuantity: 250, itemStatus: "pending" },
    ],
  },
  {
    id: "REQ-2026-0044",
    userId: "student-aisha",
    status: "pending",
    purpose: "Robotics vision test",
    location: "Lab A",
    neededByDate: "2026-12-04",
    createdAt: "2026-11-29T08:40:00.000Z",
    requesterName: "Aisha Bello",
    requesterEmail: "aisha.bello@university.edu",
    items: [
      { id: "REQ-2026-0044-1", resourceModelId: "raspberry-pi", resourceModelName: "Raspberry Pi 4", trackingType: "serialized", requestedQuantity: 1, itemStatus: "pending" },
      { id: "REQ-2026-0044-2", resourceModelId: "jumper-wires", resourceModelName: "Jumper Wire Set", trackingType: "bulk", requestedQuantity: 40, itemStatus: "pending" },
    ],
  },
];

type PolarisStore = {
  resourceModels: ResourceModel[];
  acquisitions: Acquisition[];
  bundle: DraftBundleItem[];
  requests: AssignmentRequest[];
  serializedUnits: SerializedUnit[];
  bulkStocks: BulkStock[];
  events: ResourceEvent[];
  addToBundle: (resource: ResourceModel, quantity: number) => void;
  updateBundleQuantity: (resourceModelId: string, quantity: number) => void;
  removeFromBundle: (resourceModelId: string) => void;
  clearBundle: () => void;
  submitRequest: (details: {
    purpose: string;
    location: string;
    neededByDate: string;
    returnDate: string;
  }) => AssignmentRequest | null;
  saveDecisions: (
    requestId: string,
    decisions: AssignmentRequestItem[],
  ) => void;
  processUnitReturn: (
    serializedStockId: string,
    event?: { type: ResourceEventType; description?: string },
  ) => boolean;
  logUnitEvent: (
    serializedStockId: string,
    event: { type: ResourceEventType; description?: string },
  ) => boolean;
  registerAcquisition: (form: AcquisitionFormState) => Acquisition | null;
  registerResourceModel: (
    form: NewResourceModelInput,
    initialStock?: InitialStockInput,
  ) => ResourceModel | null;
};

const StoreContext = createContext<PolarisStore | null>(null);

export function PolarisStoreProvider({ children }: { children: ReactNode }) {
  const [resourceModels, setResourceModels] = useState<ResourceModel[]>(resources);
  const [acquisitions, setAcquisitions] = useState<Acquisition[]>([]);
  const [bundle, setBundle] = useState<DraftBundleItem[]>([]);
  const [requests, setRequests] =
    useState<AssignmentRequest[]>(initialRequests);
  const [serializedUnits, setSerializedUnits] =
    useState<SerializedUnit[]>(serializedUnitsSeed);
  const [bulkStocks, setBulkStocks] =
    useState<BulkStock[]>(bulkStocksSeed);
  const [events, setEvents] = useState<ResourceEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("polaris-flow-1");
      if (saved) {
        const parsed = JSON.parse(saved) as {
          bundle?: DraftBundleItem[];
          requests?: AssignmentRequest[];
          serializedUnits?: SerializedUnit[];
          bulkStocks?: BulkStock[];
          events?: ResourceEvent[];
          resourceModels?: ResourceModel[];
          acquisitions?: Acquisition[];
        };
        const restoredUnits = parsed.serializedUnits ?? serializedUnitsSeed;
        const restoredRequests = parsed.requests ?? initialRequests;
        const seedLoanUnit = restoredUnits.find(
          (unit) => unit.id === "unit-bb-3" && unit.isAssigned,
        );
        const seedLoanAlreadyLinked = restoredRequests.some((request) =>
          request.items.some((item) =>
            item.assignedUnitIds?.includes("unit-bb-3"),
          ),
        );
        const migratedRequests =
          seedLoanUnit && !seedLoanAlreadyLinked
            ? restoredRequests.map((request) =>
                request.id === "REQ-2026-0042"
                  ? {
                      ...request,
                      items: request.items.map((item) =>
                        item.id === "REQ-2026-0042-1"
                          ? {
                              ...item,
                              requestedQuantity: 1,
                              approvedQuantity: 1,
                              assignedUnitIds: [seedLoanUnit.id],
                            }
                          : item,
                      ),
                    }
                  : request,
              )
            : restoredRequests;
        if (parsed.bundle) setBundle(parsed.bundle);
        if (parsed.resourceModels) setResourceModels(parsed.resourceModels);
        if (parsed.acquisitions) setAcquisitions(parsed.acquisitions);
        if (parsed.requests || seedLoanUnit) setRequests(migratedRequests);
        if (parsed.serializedUnits || seedLoanUnit) {
          setSerializedUnits(restoredUnits);
        }
        if (parsed.bulkStocks) setBulkStocks(parsed.bulkStocks);
        if (parsed.events) setEvents(parsed.events);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    window.localStorage.setItem(
      "polaris-flow-1",
      JSON.stringify({
        resourceModels,
        acquisitions,
        bundle,
        requests,
        serializedUnits,
        bulkStocks,
        events,
      }),
    );
  }, [
    resourceModels,
    acquisitions,
    bundle,
    requests,
    serializedUnits,
    bulkStocks,
    events,
    loaded,
  ]);

  function addToBundle(resource: ResourceModel, quantity: number) {
    const safeQuantity = Math.max(1, Math.floor(quantity));
    setBundle((current) => {
      const existing = current.find(
        (item) => item.resourceModelId === resource.id,
      );
      if (existing) {
        return current.map((item) =>
          item.resourceModelId === resource.id
            ? {
                ...item,
                requestedQuantity:
                  item.requestedQuantity + safeQuantity,
              }
            : item,
        );
      }
      return [
        ...current,
        {
          resourceModelId: resource.id,
          name: resource.name,
          trackingType: resource.trackingType,
          requestedQuantity: safeQuantity,
        },
      ];
    });
  }

  function updateBundleQuantity(resourceModelId: string, quantity: number) {
    setBundle((current) =>
      current.map((item) =>
        item.resourceModelId === resourceModelId
          ? { ...item, requestedQuantity: Math.max(1, Math.floor(quantity)) }
          : item,
      ),
    );
  }

  function removeFromBundle(resourceModelId: string) {
    setBundle((current) =>
      current.filter((item) => item.resourceModelId !== resourceModelId),
    );
  }

  function submitRequest(details: {
    purpose: string;
    location: string;
    neededByDate: string;
    returnDate: string;
  }): AssignmentRequest | null {
    if (!details.purpose.trim() || bundle.length === 0) return null;

    const request: AssignmentRequest = {
      id: `REQ-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      userId: "current-user",
      status: "pending",
      purpose: details.purpose.trim(),
      location: details.location.trim() || undefined,
      neededByDate: details.neededByDate || undefined,
      returnDate: details.returnDate || undefined,
      createdAt: new Date().toISOString(),
      requesterName: "Current User",
      requesterEmail: "current.user@university.edu",
      items: bundle.map((item) => ({
        id: `${item.resourceModelId}-${Date.now()}`,
        resourceModelId: item.resourceModelId,
        resourceModelName: item.name,
        trackingType: item.trackingType,
        requestedQuantity: item.requestedQuantity,
        itemStatus: "pending",
      })),
    };

    setRequests((current) => [request, ...current]);
    setBundle([]);
    return request;
  }

  function saveDecisions(
    requestId: string,
    decisions: AssignmentRequestItem[],
  ) {
    setRequests((current) =>
      current.map((request) => {
        if (request.id !== requestId) return request;

        const itemMap = new Map(
          decisions.map((item) => [item.id, item]),
        );
        const updatedItems = request.items.map(
          (item) => itemMap.get(item.id) ?? item,
        );

        let status: AssignmentRequest["status"] = "pending";
        const statuses = updatedItems.map((item) => item.itemStatus);
        if (statuses.every((itemStatus) => itemStatus === "refused")) {
          status = "refused";
        } else if (
          statuses.every((itemStatus) => itemStatus === "approved") &&
          updatedItems.every((item) => {
            if (item.itemStatus !== "approved") return true;
            const approvedQuantity =
              item.trackingType === "serialized" &&
              item.assignedUnitIds !== undefined
                ? item.assignedUnitIds.length
                : (item.approvedQuantity ?? item.requestedQuantity);
            return approvedQuantity >= item.requestedQuantity;
          })
        ) {
          status = "approved";
        } else if (statuses.some((itemStatus) => itemStatus !== "pending")) {
          status = "partially_approved";
        }

        return {
          ...request,
          status,
          reviewedByUserId: "manager-current",
          items: updatedItems,
        };
      }),
    );

    setSerializedUnits((current) =>
      current.map((unit) => {
        const isSelected = decisions.some(
          (item) =>
            item.itemStatus === "approved" &&
            item.assignedUnitIds?.includes(unit.id),
        );
        return isSelected ? { ...unit, isAssigned: true } : unit;
      }),
    );

    setBulkStocks((current) =>
      current.map((stock) => {
        const approvedQuantity = decisions
          .filter(
            (item) =>
              item.itemStatus === "approved" &&
              item.resourceModelId === stock.resourceModelId,
          )
          .reduce((total, item) => total + (item.approvedQuantity ?? 0), 0);

        return approvedQuantity > 0
          ? {
              ...stock,
              quantity: Math.max(0, stock.quantity - approvedQuantity),
            }
          : stock;
      }),
    );
  }

  function createResourceEvent(
    unit: SerializedUnit,
    type: ResourceEventType,
    description?: string,
  ): ResourceEvent | null {
    const resource = resourceModels.find(
      (entry) => entry.id === unit.resourceModelId,
    );
    if (!resource) return null;

    return {
      id: `event-${unit.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      serializedStockId: unit.id,
      serialNumber: unit.serialNumber,
      resourceModelId: resource.id,
      resourceModelName: resource.name,
      type,
      description: description?.trim() || undefined,
      loggedByUserId: "manager-current",
      loggedByName: "Lab Manager",
      createdAt: new Date().toISOString(),
    };
  }

  function processUnitReturn(
    serializedStockId: string,
    event?: { type: ResourceEventType; description?: string },
  ): boolean {
    const unit = serializedUnits.find(
      (entry) => entry.id === serializedStockId,
    );
    if (!unit?.isAssigned) return false;

    const resourceEvent = event
      ? createResourceEvent(unit, event.type, event.description)
      : null;
    if (event && !resourceEvent) return false;

    setSerializedUnits((current) =>
      current.map((entry) =>
        entry.id === serializedStockId
          ? {
              ...entry,
              isAssigned: false,
              state: event ? stateForEvent(event.type) : "in_service",
            }
          : entry,
      ),
    );
    if (resourceEvent) {
      setEvents((current) => [resourceEvent, ...current]);
    }
    return true;
  }

  function logUnitEvent(
    serializedStockId: string,
    event: { type: ResourceEventType; description?: string },
  ): boolean {
    const unit = serializedUnits.find(
      (entry) => entry.id === serializedStockId,
    );
    if (!unit) return false;

    const resourceEvent = createResourceEvent(
      unit,
      event.type,
      event.description,
    );
    if (!resourceEvent) return false;

    setSerializedUnits((current) =>
      current.map((entry) =>
        entry.id === serializedStockId
          ? { ...entry, state: stateForEvent(event.type) }
          : entry,
      ),
    );
    setEvents((current) => [resourceEvent, ...current]);
    return true;
  }

  function registerAcquisition(
    form: AcquisitionFormState,
  ): Acquisition | null {
    const existingModel =
      form.modelMode === "existing"
        ? resourceModels.find((model) => model.id === form.resourceModelId)
        : undefined;
    const newModelName = form.newModel?.name.trim();
    if (
      !form.supplier.trim() ||
      !form.acquisitionDate ||
      !form.defaultLocation.trim() ||
      !Number.isInteger(form.quantity) ||
      form.quantity < 1 ||
      (form.modelMode === "existing" && !existingModel) ||
      (form.modelMode === "new" &&
        (!form.newModel || !newModelName || !form.newModel.trackingType))
    ) {
      return null;
    }

    if (form.modelMode === "new" && !form.newModel) return null;
    const trackingType =
      existingModel?.trackingType ?? form.newModel?.trackingType;
    if (!trackingType) return null;
    const rowsValid =
      trackingType === "serialized"
        ? form.serializedRows.length === form.quantity &&
          form.serializedRows.every((row) => row.serialNumber.trim())
        : form.bulkKitRows.length === form.quantity &&
          form.bulkKitRows.every(
            (row) =>
              Number.isInteger(row.numberOfPieces) && row.numberOfPieces > 0,
          );
    if (!rowsValid) return null;

    const totalPiecesAdded =
      trackingType === "bulk"
        ? form.bulkKitRows.reduce(
            (total, row) => total + row.numberOfPieces,
            0,
          )
        : undefined;
    const newModel = form.newModel;
    const model: ResourceModel = existingModel ?? {
      id: `resource-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: newModelName ?? "",
      description: newModel?.description?.trim() ?? "",
      image: newModel?.image?.trim() || undefined,
      trackingType,
      lowQuantityThreshold: newModel?.lowQuantityThreshold,
      availableCount:
        trackingType === "serialized" ? form.quantity : (totalPiecesAdded ?? 0),
    };
    const acquisition: Acquisition = {
      id: `ACQ-${new Date().getFullYear()}-${Date.now()}`,
      resourceModelId: model.id,
      resourceModelName: model.name,
      trackingType,
      supplier: form.supplier.trim(),
      acquisitionDate: form.acquisitionDate,
      defaultLocation: form.defaultLocation.trim(),
      quantity: form.quantity,
      totalPiecesAdded,
      createdAt: new Date().toISOString(),
    };

    if (form.modelMode === "new") {
      setResourceModels((current) => [...current, model]);
    } else {
      const availableAdded =
        trackingType === "serialized" ? form.quantity : (totalPiecesAdded ?? 0);
      setResourceModels((current) =>
        current.map((entry) =>
          entry.id === model.id
            ? {
                ...entry,
                availableCount: entry.availableCount + availableAdded,
              }
            : entry,
        ),
      );
    }

    if (trackingType === "serialized") {
      setSerializedUnits((current) => [
        ...current,
        ...form.serializedRows.map((row, index) => ({
          id: `${acquisition.id}-unit-${index + 1}`,
          resourceModelId: model.id,
          serialNumber: row.serialNumber.trim(),
          location: row.location?.trim() || form.defaultLocation.trim(),
          state: "in_service" as const,
          isAssigned: false,
        })),
      ]);
    } else {
      setBulkStocks((current) => [
        ...current,
        ...form.bulkKitRows.map((row, index) => ({
          id: `${acquisition.id}-kit-${index + 1}`,
          resourceModelId: model.id,
          location: form.defaultLocation.trim(),
          quantity: row.numberOfPieces,
          serialNumber: row.serialNumber?.trim() || undefined,
          lowQuantityThreshold: model.lowQuantityThreshold,
        })),
      ]);
    }

    setAcquisitions((current) => [acquisition, ...current]);
    return acquisition;
  }

  function registerResourceModel(
    form: NewResourceModelInput,
    initialStock?: InitialStockInput,
  ): ResourceModel | null {
    const name = form.name.trim();
    const threshold = form.lowQuantityThreshold;
    if (
      !name ||
      (threshold !== undefined &&
        (!Number.isInteger(threshold) || threshold < 0))
    ) {
      return null;
    }

    if (
      initialStock &&
      (!initialStock.defaultLocation.trim() ||
        !Number.isInteger(initialStock.quantity) ||
        initialStock.quantity < 1)
    ) {
      return null;
    }

    if (initialStock) {
      const rowsValid =
        form.trackingType === "serialized"
          ? initialStock.serializedRows.length === initialStock.quantity &&
            initialStock.serializedRows.every((row) => row.serialNumber.trim())
          : initialStock.bulkKitRows.length === initialStock.quantity &&
            initialStock.bulkKitRows.every(
              (row) =>
                Number.isInteger(row.numberOfPieces) &&
                row.numberOfPieces > 0,
            );
      if (!rowsValid) return null;
    }

    const totalPieces =
      initialStock && form.trackingType === "bulk"
        ? initialStock.bulkKitRows.reduce(
            (total, row) => total + row.numberOfPieces,
            0,
          )
        : 0;
    const model: ResourceModel = {
      id: `resource-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      description: form.description?.trim() ?? "",
      image: form.image?.trim() || undefined,
      trackingType: form.trackingType,
      lowQuantityThreshold: threshold,
      availableCount:
        form.trackingType === "serialized"
          ? (initialStock?.quantity ?? 0)
          : totalPieces,
    };

    setResourceModels((current) => [...current, model]);
    if (initialStock && form.trackingType === "serialized") {
      setSerializedUnits((current) => [
        ...current,
        ...initialStock.serializedRows.map((row, index) => ({
          id: `${model.id}-unit-${index + 1}`,
          resourceModelId: model.id,
          serialNumber: row.serialNumber.trim(),
          location: row.location?.trim() || initialStock.defaultLocation.trim(),
          state: "in_service" as const,
          isAssigned: false,
        })),
      ]);
    } else if (initialStock && form.trackingType === "bulk") {
      setBulkStocks((current) => [
        ...current,
        ...initialStock.bulkKitRows.map((row, index) => ({
          id: `${model.id}-kit-${index + 1}`,
          resourceModelId: model.id,
          location: initialStock.defaultLocation.trim(),
          quantity: row.numberOfPieces,
          lowQuantityThreshold: threshold,
          serialNumber: row.serialNumber?.trim() || undefined,
        })),
      ]);
    }

    return model;
  }

  return (
    <StoreContext.Provider
      value={{
        resourceModels,
        acquisitions,
        bundle,
        requests,
        serializedUnits,
        bulkStocks,
        events,
        addToBundle,
        updateBundleQuantity,
        removeFromBundle,
        clearBundle: () => setBundle([]),
        submitRequest,
        saveDecisions,
        processUnitReturn,
        logUnitEvent,
        registerAcquisition,
        registerResourceModel,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function usePolarisStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("usePolarisStore must be used within PolarisStoreProvider");
  return store;
}
