import type {
  BulkKitRowInput,
  SerializedStockRowInput,
  TrackingType,
} from "./polaris-types";

type StockItemsBatchInputProps = {
  trackingType: TrackingType;
  serializedRows: SerializedStockRowInput[];
  bulkKitRows: BulkKitRowInput[];
  defaultLocation?: string;
  existingSerials: string[];
  requireBulkSerialNumber?: boolean;
  onSerializedRowsChange: (rows: SerializedStockRowInput[]) => void;
  onBulkKitRowsChange: (rows: BulkKitRowInput[]) => void;
};

export function StockItemsBatchInput({
  trackingType,
  serializedRows,
  bulkKitRows,
  defaultLocation,
  existingSerials,
  requireBulkSerialNumber = false,
  onSerializedRowsChange,
  onBulkKitRowsChange,
}: StockItemsBatchInputProps) {
  const duplicateSerials = getDuplicateSerials(
    trackingType === "serialized"
      ? serializedRows.map((row) => row.serialNumber)
      : bulkKitRows.map((row) => row.serialNumber ?? ""),
    existingSerials,
  );
  const duplicateWarning = duplicateSerials.length > 0 && (
    <p className="duplicate-warning" role="status">
      Duplicate serial tag{duplicateSerials.length === 1 ? "" : "s"} found:{" "}
      {duplicateSerials.join(", ")}. You can still save, but please verify the
      tags.
    </p>
  );

  if (trackingType === "serialized") {
    return (
      <div className="acquisition-row-section">
        <h3>Serialized units</h3>
        <p>
          Add a serial number for each unit. Leave location blank to use the
          default location.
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
                  onSerializedRowsChange(
                    serializedRows.map((entry, rowIndex) =>
                      rowIndex === index
                        ? { ...entry, serialNumber: event.target.value }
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
                  onSerializedRowsChange(
                    serializedRows.map((entry, rowIndex) =>
                      rowIndex === index
                        ? { ...entry, location: event.target.value }
                        : entry,
                    ),
                  )
                }
                placeholder={defaultLocation || "Default location"}
              />
            </label>
          </div>
        ))}
        {duplicateWarning}
      </div>
    );
  }

  return (
    <div className="acquisition-row-section">
      <h3>Bulk kits / boxes</h3>
      <p>Each row is one kit or box; pieces are counted individually.</p>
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
                onBulkKitRowsChange(
                  bulkKitRows.map((entry, rowIndex) =>
                    rowIndex === index
                      ? {
                          ...entry,
                          numberOfPieces: Number(event.target.value),
                        }
                      : entry,
                  ),
                )
              }
            />
          </label>
          <label className="acquisition-field">
            Serial tag{" "}
            {requireBulkSerialNumber ? (
              <span aria-hidden="true">*</span>
            ) : (
              "(optional)"
            )}
            <input
              required={requireBulkSerialNumber}
              value={row.serialNumber ?? ""}
              onChange={(event) =>
                onBulkKitRowsChange(
                  bulkKitRows.map((entry, rowIndex) =>
                    rowIndex === index
                      ? { ...entry, serialNumber: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="Optional tag"
            />
          </label>
        </div>
      ))}
      {duplicateWarning}
      <p className="bulk-piece-total">
        Total pieces to add:{" "}
        {bulkKitRows.reduce(
          (total, row) => total + (row.numberOfPieces || 0),
          0,
        )}
      </p>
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
