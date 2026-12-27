export type TrackingType = "serialized" | "bulk";

export type ResourceModel = {
  id: string;
  name: string;
  description: string;
  image?: string;
  trackingType: TrackingType;
  lowQuantityThreshold?: number;
  availableCount: number;
  isLowStock?: boolean;
};

export type DraftBundleItem = {
  resourceModelId: string;
  name: string;
  trackingType: TrackingType;
  requestedQuantity: number;
};

export type AssignmentRequestItem = {
  id: string;
  resourceModelId: string;
  resourceModelName: string;
  trackingType: TrackingType;
  requestedQuantity: number;
  itemStatus: "pending" | "approved" | "refused";
  approvedQuantity?: number;
  assignedUnitIds?: string[];
  refusalReason?: string;
};

export type AssignmentRequest = {
  id: string;
  userId: string;
  status:
    | "pending"
    | "pending_supervisor"
    | "pending_admin"
    | "partially_approved"
    | "approved"
    | "refused"
    | "cancelled";
  purpose: string;
  location?: string;
  neededByDate?: string;
  returnDate?: string;
  createdAt: string;
  items: AssignmentRequestItem[];
  requesterName?: string;
  requesterEmail?: string;
  reviewedByUserId?: string;
  reviewedByUserId2?: string;
};

export type SerializedUnit = {
  id: string;
  resourceModelId: string;
  serialNumber: string;
  location: string;
  state: "in_service" | "in_maintenance" | "out_of_service";
  isAssigned: boolean;
};

export type BulkStock = {
  id: string;
  resourceModelId: string;
  location: string;
  quantity: number;
  lowQuantityThreshold?: number;
  serialNumber?: string;
};

export type ResourceEventType =
  | "breakdown"
  | "repair"
  | "preventive_maintenance";

export type ResourceEvent = {
  id: string;
  serializedStockId: string;
  serialNumber: string;
  resourceModelId: string;
  resourceModelName: string;
  type: ResourceEventType;
  description?: string;
  loggedByUserId: string;
  loggedByName?: string;
  createdAt: string;
};

export type NewResourceModelInput = {
  name: string;
  description?: string;
  image?: string;
  trackingType: TrackingType;
  lowQuantityThreshold?: number;
};

export type SerializedStockRowInput = {
  serialNumber: string;
  location?: string;
};

export type BulkKitRowInput = {
  serialNumber?: string;
  numberOfPieces: number;
};

export type AcquisitionFormState = {
  modelMode: "existing" | "new";
  resourceModelId?: string;
  newModel?: NewResourceModelInput;
  supplier: string;
  acquisitionDate: string;
  defaultLocation: string;
  quantity: number;
  serializedRows: SerializedStockRowInput[];
  bulkKitRows: BulkKitRowInput[];
};

export type InitialStockInput = {
  defaultLocation: string;
  quantity: number;
  serializedRows: SerializedStockRowInput[];
  bulkKitRows: BulkKitRowInput[];
};

export type Acquisition = {
  id: string;
  resourceModelId: string;
  resourceModelName: string;
  trackingType: TrackingType;
  supplier: string;
  acquisitionDate: string;
  defaultLocation: string;
  quantity: number;
  totalPiecesAdded?: number;
  createdAt: string;
};
