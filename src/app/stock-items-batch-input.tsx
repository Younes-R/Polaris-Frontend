import type { BulkKitRowInput, SerializedStockRowInput, TrackingType } from "./polaris-types";
import { useTranslations } from "next-intl";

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
  const t = useTranslations("stockInput");
  const duplicateSerials = getDuplicateSerials(
    trackingType === "serialized"
      ? serializedRows.map((row) => row.serialNumber)
      : bulkKitRows.map((row) => row.serialNumber ?? ""),
    existingSerials,
  );
  const duplicateWarning = duplicateSerials.length > 0 && (
    <p
      className="duplicate-warning"
      role="status"
    >
      {t("duplicateSerials", {
        count: duplicateSerials.length,
        serials: duplicateSerials.join(", "),
      })}
    </p>
  );

  if (trackingType === "serialized") {
    return (
      <div className="acquisition-row-section">
        <h3>{t("serializedUnits")}</h3>
        <p>{t("serializedHint")}</p>
        {serializedRows.map((row, index) => (
          <div
            className="acquisition-row"
            key={index}
          >
            <span className="row-number">{index + 1}</span>
            <label className="acquisition-field">
              {t("serialNumber")} <span aria-hidden="true">*</span>
              <input
                required
                value={row.serialNumber}
                onChange={(event) =>
                  onSerializedRowsChange(
                    serializedRows.map((entry, rowIndex) =>
                      rowIndex === index ? { ...entry, serialNumber: event.target.value } : entry,
                    ),
                  )
                }
                placeholder={t("serialPlaceholder")}
              />
            </label>
            <label className="acquisition-field">
              {t("locationOverride")}
              <input
                value={row.location ?? ""}
                onChange={(event) =>
                  onSerializedRowsChange(
                    serializedRows.map((entry, rowIndex) =>
                      rowIndex === index ? { ...entry, location: event.target.value } : entry,
                    ),
                  )
                }
                placeholder={defaultLocation || t("defaultLocation")}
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
      <h3>{t("bulkKits")}</h3>
      <p>{t("bulkHint")}</p>
      {bulkKitRows.map((row, index) => (
        <div
          className="acquisition-row bulk-acquisition-row"
          key={index}
        >
          <span className="row-number">{index + 1}</span>
          <label className="acquisition-field">
            {t("piecesInKit")} <span aria-hidden="true">*</span>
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
            {t("serialTag")}{" "}
            {requireBulkSerialNumber ? (
              <span aria-hidden="true">*</span>
            ) : (
              t("optional")
            )}
            <input
              required={requireBulkSerialNumber}
              value={row.serialNumber ?? ""}
              onChange={(event) =>
                onBulkKitRowsChange(
                  bulkKitRows.map((entry, rowIndex) =>
                    rowIndex === index ? { ...entry, serialNumber: event.target.value } : entry,
                  ),
                )
              }
              placeholder={t("insertTag")}
            />
          </label>
        </div>
      ))}
      {duplicateWarning}
      <p className="bulk-piece-total">
        {t("totalPieces", {
          count: bulkKitRows.reduce(
            (total, row) => total + (row.numberOfPieces || 0),
            0,
          ),
        })}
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
