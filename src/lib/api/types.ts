export type TrackingType = "SERIALIZED" | "BULK";

export type SerializedStockState =
  | "IN_SERVICE"
  | "OUT_OF_SERVICE"
  | "IN_MAINTENANCE";

export type AssignmentRequestStatus =
  | "PENDING"
  | "PENDING_SUPERVISOR"
  | "PENDING_ADMIN"
  | "PARTIALLY_APPROVED"
  | "APPROVED"
  | "REFUSED"
  | "CANCELED";

export type UserRole =
  | "ADMIN"
  | "LAB_MEMBER"
  | "WAITING_ASSIGNMENT"
  | "INTERN";

export type UserResponse = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  supervisorId?: number | null;
  supervisor?: {
    firstName: string;
    lastName: string;
  } | null;
};

export type UpdateUserRoleDto = {
  role: UserRole;
  supervisorId?: number | null;
};

export type UserProfile = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: number | null;
  role: UserRole;
  supervisorId: number | null;
  supervisor: {
    firstName: string;
    lastName: string;
    email: string;
  } | null;
};

export type UpdateProfilePayload = {
  firstName?: string;
  lastName?: string;
  phoneNumber?: number;
};

export type UpdateProfileResponse = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: number | null;
  role: UserRole;
};

export type SupervisorReviewDecision = "APPROVE" | "REFUSE";

export type AssignmentDecision = "APPROVED" | "REFUSED";

export type ResourceEventType =
  | "BREAKDOWN"
  | "REPAIR"
  | "PREVENTIVE_MAINTENANCE";

export type CreateUserDto = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: number;
  password: string;
};

export type LoginUserDto = {
  email: string;
  password: string;
};

export type CreateResourceDto = {
  name: string;
  description: string;
  trackingType: TrackingType;
  lowQuantityThreshold: number;
};

export type InitialSerializedItemDto = {
  serialNumber: string;
  location?: string;
};

export type InitialBulkKitDto = {
  serialNumber: string;
  numberOfPieces: number;
  location?: string;
};

export type CreateResourceWithStockDto = CreateResourceDto & {
  defaultLocation?: string;
  serializedItems?: InitialSerializedItemDto[];
  bulkKits?: InitialBulkKitDto[];
};

export type UpdateResourceDto = Partial<CreateResourceDto>;

export type CreateSerializedItemDto = {
  serialNumber: string;
  location: string;
  resourceModelId: number;
};

export type CreateBulkItemDto = {
  serialNumber: string;
  location: string;
  quantity: number;
  resourceModelId: number;
};

export type UpdateSerializedItemDto = Partial<CreateSerializedItemDto>;
export type UpdateBulkItemDto = Partial<CreateBulkItemDto>;

export type CreateResourceEventDto = {
  type: ResourceEventType;
  description?: string;
  nextState?: SerializedStockState;
};

export type CreateAssignmentItemDto = {
  resourceModelId: number;
  requestedQuantity: number;
};

export type CreateAssignmentDto = {
  purpose: string;
  location: string;
  neededByDate: string;
  returnDate: string;
  items: [CreateAssignmentItemDto, ...CreateAssignmentItemDto[]];
};

export type BulkDeductionDto = {
  bulkStockId: number;
  quantity: number;
};

export type ReviewAssignmentItemDto = {
  assignmentRequestItemId: number;
  decision: AssignmentDecision;
  serialiazedStockIds?: number[];
  bulkDeductions?: BulkDeductionDto[];
  approvedQuantity?: number;
  refusalReason?: string;
};

export type ReviewAssignmentRequestDto = {
  decisions: [ReviewAssignmentItemDto, ...ReviewAssignmentItemDto[]];
};

export type ReturnAssignmentUnitDto = {
  quantityToReturn?: number;
  state?: SerializedStockState;
};

export type ReturnSerializedUnitDto = {
  state?: SerializedStockState;
};

export type ReturnBulkUnitDto = {
  quantityToReturn: number;
};

export type AssignmentUnit = {
  unitId: number;
  assignmentReqItemId: number;
  serializedStockId: number | null;
  bulkStockId: number | null;
  allocatedQuantity: number;
  returnedQuantity: number;
  returnedByDate: string | null;
  serialiazedStock?: SerialiazedStock | null;
  bulkStock?: BulkStock | null;
};

export type ResourceEvent = {
  eventId?: number;
  type: ResourceEventType;
  description: string;
  idempotencyKey?: string | null;
  serializedStockId: number;
  userId?: number;
  createdAt?: string;
};

export type ReturnSerializedUnitResponse = {
  unit: AssignmentUnit;
  state: SerializedStockState;
};

export type ReturnBulkUnitResponse = {
  unit: AssignmentUnit;
  fullyReturned: boolean;
};

export type CreateResourceEventResponse = {
  event: ResourceEvent;
  replayed: boolean;
};

export type NewResourceModelDto = CreateResourceDto;

export type SerializedAcquisitionItemDto = {
  serialNumber: string;
  location?: string;
};

export type BulkAcquisitionKitDto = {
  serialNumber: string;
  numberOfPieces: number;
  location?: string;
};

type CreateAcquisitionBaseDto = {
  supplier: string;
  acquisitionDate: string;
  defaultLocation: string;
  serializedItems?: SerializedAcquisitionItemDto[];
  bulkKits?: BulkAcquisitionKitDto[];
};

export type CreateAcquisitionDto = CreateAcquisitionBaseDto &
  (
    | { resourceModelId: number; newModel?: never }
    | { resourceModelId?: never; newModel: NewResourceModelDto }
  );

export type AcquisitionResponse = {
  supplier: string;
  acquisitionDate: string;
  createdAt: string;
  resourceModel: Pick<
    ResourceModelResponse,
    "resourceModelId" | "name" | "trackingType"
  >;
};

export type ResourceModelResponse = {
  resourceModelId: number;
  name: string;
  description: string;
  trackingType: TrackingType;
  lowQuantityThreshold: number;
  createdAt?: string;
  serialiazedStocks?: SerialiazedStock[];
  bulkStocks?: BulkStock[];
};

export type ResourceWithStockResponse =
  | (ResourceModelResponse & {
      trackingType: "SERIALIZED";
      stock: {
        totalUnits: number;
        availableUnits: number;
        assignedUnits: number;
        outOfServiceUnits: number;
        inMaintenanceUnits: number;
        isLowStock: boolean;
      };
    })
  | (ResourceModelResponse & {
      trackingType: "BULK";
      stock: {
        totalQuantity: number;
        totalBins: number;
        isLowStock: boolean;
      };
    });

export type AssignmentRequestItemResponse = {
  AssignmentRequestItemId: number;
  resourceModelId: number;
  resourceAssignmentRequestId: number;
  requestedQuantity: number;
  status: "PENDING" | "APPROVED" | "REFUSED";
  assignmentUnits?: AssignmentUnit[];
  resourceModel?: Pick<
    ResourceModelResponse,
    "resourceModelId" | "name" | "trackingType"
  >;
};

export type AssignmentRequestItemWithUnitsResponse = Omit<
  AssignmentRequestItemResponse,
  "assignmentUnits" | "resourceModel"
> & {
  assignmentUnits: AssignmentUnit[];
  resourceModel: Pick<
    ResourceModelResponse,
    "resourceModelId" | "name" | "trackingType"
  >;
};

export type AssignmentRequestResponse = {
  ResourceAssignmentRequestId: number;
  userId: number;
  purpose: string;
  location: string;
  status: AssignmentRequestStatus;
  neededByDate: string;
  returnDate: string;
  reviewedByUserId: number | null;
  reviewedByUserId2?: number | null;
  createdAt: string;
  assignmentRequestItems: AssignmentRequestItemResponse[];
};

export type AssignmentRequestWithUnitsResponse = Omit<
  AssignmentRequestResponse,
  "assignmentRequestItems"
> & {
  assignmentRequestItems: AssignmentRequestItemWithUnitsResponse[];
};

export type AssignmentRequestDetailResponse = Omit<
  AssignmentRequestResponse,
  "assignmentRequestItems"
> & {
  assignmentRequestItems: (Omit<
    AssignmentRequestItemResponse,
    "resourceModel"
  > & { resourceModel: ResourceModelResponse })[];
};

export type AssignmentRequestDetailWithUnitsResponse = Omit<
  AssignmentRequestDetailResponse,
  "assignmentRequestItems"
> & {
  assignmentRequestItems: (AssignmentRequestDetailResponse["assignmentRequestItems"][number] & {
    assignmentUnits: AssignmentUnit[];
  })[];
};

export type SerialiazedStock = {
  serialiazedStockId: number;
  serialNumber: string;
  location: string;
  state: SerializedStockState;
  isAssigned: boolean;
  resourceModelId: number;
  createdAt?: string;
};

export type BulkStock = {
  bulkStockId: number;
  serialNumber: string;
  location: string;
  quantity: number;
  resourceModelId: number;
  createdAt?: string;
};

export type ItemsResponse = [SerialiazedStock[], BulkStock[]];
