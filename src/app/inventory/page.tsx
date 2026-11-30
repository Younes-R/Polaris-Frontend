"use client";

import { resources, usePolarisStore } from "../polaris-store";

export default function InventoryPage() {
  const { serializedUnits, bulkStocks } = usePolarisStore();

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Stock overview</p>
          <h1>Inventory</h1>
        </div>
      </div>

      <div className="inventory-grid">
        {resources.map((resource) => {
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
                    <span className="tracking-badge serialized">Serialized</span>
                    <h2>{resource.name}</h2>
                  </div>
                  <strong>
                    {available} available
                  </strong>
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
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          }

          const stock = bulkStocks.find(
            (entry) => entry.resourceModelId === resource.id,
          );
          if (!stock) return null;
          const low =
            stock.quantity < (stock.lowQuantityThreshold ?? 0);

          return (
            <article className="inventory-card" key={resource.id}>
              <div className="inventory-card-header">
                <div>
                  <span className="tracking-badge bulk">Bulk pieces</span>
                  <h2>{resource.name}</h2>
                </div>
                <div className="bulk-total">
                  <strong>{stock.quantity}</strong>
                  <span>pieces</span>
                </div>
              </div>
              {low && (
                <div className="low-stock inventory-low">
                  Low stock: below {stock.lowQuantityThreshold} piece threshold
                </div>
              )}
              <div className="bulk-location">
                <span>Location</span>
                <strong>{stock.location}</strong>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
