"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { usePolarisStore } from "../polaris-store";
import type { ResourceModel } from "../polaris-types";

export default function CatalogPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "serialized" | "bulk">("all");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [purpose, setPurpose] = useState("");
  const [location, setLocation] = useState("");
  const [neededByDate, setNeededByDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [error, setError] = useState("");
  const {
    bundle,
    resourceModels,
    addToBundle,
    updateBundleQuantity,
    removeFromBundle,
    clearBundle,
    submitRequest,
  } = usePolarisStore();

  useEffect(() => {
    if (window.location.hash === "#bundle") setSheetOpen(true);
  }, []);

  const filtered = resourceModels.filter((resource) => {
    const matchesSearch =
      resource.name.toLowerCase().includes(search.toLowerCase()) ||
      resource.description.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "all" || resource.trackingType === filter;
    return matchesSearch && matchesFilter;
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = submitRequest({
      purpose,
      location,
      neededByDate,
      returnDate,
    });
    if (!request) {
      setError("Add at least one item and enter a purpose.");
      return;
    }
    setError("");
    setPurpose("");
    setLocation("");
    setNeededByDate("");
    setReturnDate("");
    setSheetOpen(false);
    router.push("/my-requests");
  }

  return (
    <div className="catalog-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Lab inventory</p>
          <h1>Resource catalog</h1>
        </div>
        <button
          id="bundle"
          className="button secondary"
          type="button"
          onClick={() => setSheetOpen(true)}
        >
          Bundle <span className="count-badge">{bundle.length}</span>
        </button>
      </div>

      <div className="catalog-toolbar">
        <label className="search-field">
          <span className="sr-only">Search resources</span>
          <input
            type="search"
            placeholder="Search resources..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="filter-select"
          aria-label="Filter by tracking type"
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value as "all" | "serialized" | "bulk")
          }
        >
          <option value="all">All types</option>
          <option value="serialized">Serialized</option>
          <option value="bulk">Bulk pieces</option>
        </select>
      </div>

      <div className="resource-grid">
        {filtered.map((resource) => (
          <ResourceCard
            key={resource.id}
            resource={resource}
            quantity={quantities[resource.id] ?? 1}
            onQuantityChange={(quantity) =>
              setQuantities((current) => ({
                ...current,
                [resource.id]: quantity,
              }))
            }
            onAdd={() => {
              addToBundle(resource, quantities[resource.id] ?? 1)
              setQuantities((current) => ({ ...current, [resource.id]: 1 }));
            }}
          />
        ))}
      </div>

      {sheetOpen && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label="Close bundle"
            onClick={() => setSheetOpen(false)}
          />
          <aside className="bundle-sheet" aria-label="Request bundle">
            <div className="sheet-header">
              <div>
                <p className="eyebrow">Draft request</p>
                <h2>Request bundle</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setSheetOpen(false)}
              >
                x
              </button>
            </div>

            <form className="bundle-form" onSubmit={handleSubmit}>
              <div className="bundle-items">
                {bundle.length === 0 ? (
                  <div className="empty-state compact">
                    <h3>Your bundle is empty</h3>
                    <p>Add resources from the catalog to start a request.</p>
                  </div>
                ) : (
                  bundle.map((item) => (
                    <div className="bundle-item" key={item.resourceModelId}>
                      <div className="bundle-item-copy">
                        <strong>{item.name}</strong>
                        <span>
                          {item.trackingType === "serialized"
                            ? "Serialized units"
                            : "Individual pieces"}
                        </span>
                      </div>
                      <div className="quantity-control">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name}`}
                          onClick={() =>
                            updateBundleQuantity(
                              item.resourceModelId,
                              item.requestedQuantity - 1,
                            )
                          }
                        >
                          -
                        </button>
                        <input
                          aria-label={`Quantity for ${item.name}`}
                          type="number"
                          min="1"
                          value={item.requestedQuantity}
                          onChange={(event) =>
                            updateBundleQuantity(
                              item.resourceModelId,
                              Number(event.target.value),
                            )
                          }
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${item.name}`}
                          onClick={() =>
                            updateBundleQuantity(
                              item.resourceModelId,
                              item.requestedQuantity + 1,
                            )
                          }
                        >
                          +
                        </button>
                        <button
                          className="remove-button"
                          type="button"
                          onClick={() =>
                            removeFromBundle(item.resourceModelId)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {bundle.length > 0 && (
                <button
                  className="text-button"
                  type="button"
                  onClick={clearBundle}
                >
                  Clear bundle
                </button>
              )}

              <div className="form-fields">
                <label>
                  Purpose <span aria-hidden="true">*</span>
                  <textarea
                    required
                    value={purpose}
                    onChange={(event) => setPurpose(event.target.value)}
                    placeholder="Describe what this request is for"
                  />
                </label>
                <label>
                  Location
                  <input
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder="e.g. Lab 204"
                  />
                </label>
                <div className="date-fields">
                  <label>
                    Needed by
                    <input
                      type="date"
                      value={neededByDate}
                      onChange={(event) => setNeededByDate(event.target.value)}
                    />
                  </label>
                  <label>
                    Return date
                    <input
                      type="date"
                      value={returnDate}
                      onChange={(event) => setReturnDate(event.target.value)}
                    />
                  </label>
                </div>
              </div>
              {error && <p className="form-error">{error}</p>}
              <button
                className="button primary submit-button"
                type="submit"
                disabled={bundle.length === 0}
              >
                Submit request
              </button>
            </form>
          </aside>
        </>
      )}
    </div>
  );
}

function ResourceCard({
  resource,
  quantity,
  onQuantityChange,
  onAdd,
}: {
  resource: ResourceModel;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  onAdd: () => void;
}) {
  const [addedMessage, setAddedMessage] = useState("");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  function handleAdd() {
    onAdd();
    setAddedMessage(
      `Added ${quantity} ${resource.trackingType === "bulk" ? "pieces" : quantity === 1 ? "unit" : "units"} of ${resource.name} to your bundle.`,
    );
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setAddedMessage(""), 3000);
  }

  return (
    <article className="resource-card">
      <div className="resource-card-top">
        <span className={`tracking-badge ${resource.trackingType}`}>
          {resource.trackingType === "serialized" ? "Serialized" : "Bulk"}
        </span>
        <span
          className={
            resource.availableCount <= (resource.lowQuantityThreshold ?? 5)
              ? "availability low"
              : "availability"
          }
        >
          {resource.availableCount} available
        </span>
      </div>
      <div>
        <h2>{resource.name}</h2>
        <p>{resource.description}</p>
      </div>
      <div className="resource-actions">
        <label>
          Quantity
          <input
            type="number"
            min="1"
            max={resource.availableCount}
            value={quantity}
            onChange={(event) =>
              onQuantityChange(
                Math.max(
                  1,
                  Math.min(resource.availableCount, Number(event.target.value)),
                ),
              )
            }
          />
        </label>
        <button className="button primary" type="button" onClick={handleAdd}>
          Add to bundle
        </button>
      </div>
      <p className="add-feedback" role="status" aria-live="polite">
        {addedMessage}
      </p>
      <p className="tracking-note">
        {resource.trackingType === "serialized"
          ? "Specific serial units are assigned upon approval."
          : "Pieces are counted individually."}
      </p>
    </article>
  );
}
