"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { apiClient, type ResourceWithStockResponse } from "@/lib/api";
import { useAuth } from "../auth-provider";
import { usePolarisStore } from "../polaris-store";
import type { ResourceModel } from "../polaris-types";
import { useTranslations } from "next-intl";

export default function CatalogPage() {
  const router = useRouter();
  const t = useTranslations("catalog");
  const tRef = useRef(t);
  const { role, status } = useAuth();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "serialized" | "bulk">("all");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [sheetOverride, setSheetOverride] = useState<boolean | null>(null);
  const bundleHashOpen = useSyncExternalStore(
    subscribeToHashChange,
    isBundleHash,
    () => false,
  );
  const [purpose, setPurpose] = useState("");
  const [location, setLocation] = useState("");
  const [neededByDate, setNeededByDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [error, setError] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [catalogResources, setCatalogResources] = useState<ResourceModel[]>([]);
  const {
    bundle,
    addToBundle,
    updateBundleQuantity,
    removeFromBundle,
    clearBundle,
  } = usePolarisStore();
  const sheetOpen = sheetOverride ?? bundleHashOpen;

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      (role !== "ADMIN" &&
        role !== "LAB_MEMBER" &&
        role !== "INTERN")
    ) {
      return;
    }
    const controller = new AbortController();
    apiClient.resources
      .listWithStock(controller.signal)
      .then((resources) =>
        setCatalogResources(resources.map(mapCatalogResource)),
      )
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setCatalogError(
          requestError instanceof Error
            ? requestError.message
            : tRef.current("loadError"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogLoading(false);
      });

    return () => controller.abort();
  }, [role, status]);

  const filtered = catalogResources.filter((resource) => {
    const matchesSearch =
      resource.name.toLowerCase().includes(search.toLowerCase()) ||
      resource.description.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "all" || resource.trackingType === filter;
    return matchesSearch && matchesFilter;
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (
      bundle.length === 0 ||
      !purpose.trim() ||
      !location.trim() ||
      !neededByDate ||
      !returnDate
    ) {
      setError(t("requiredFields"));
      return;
    }
    if (returnDate < neededByDate) {
      setError(t("dateOrder"));
      return;
    }

    const items = bundle.map((item) => ({
      resourceModelId: Number(item.resourceModelId),
      requestedQuantity: item.requestedQuantity,
    }));
    if (
      items.some(
        (item) =>
          !Number.isInteger(item.resourceModelId) ||
          item.resourceModelId < 1 ||
          !Number.isInteger(item.requestedQuantity) ||
          item.requestedQuantity < 1,
      )
    ) {
      setError(t("invalidBundleItem"));
      return;
    }

    const [firstItem, ...remainingItems] = items;
    if (!firstItem) {
      setError(t("addItemBeforeSubmit"));
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.assignments.create({
        purpose: purpose.trim(),
        location: location.trim(),
        neededByDate: new Date(
          `${neededByDate}T00:00:00.000Z`,
        ).toISOString(),
        returnDate: new Date(`${returnDate}T00:00:00.000Z`).toISOString(),
        items: [firstItem, ...remainingItems],
      });
      clearBundle();
      setPurpose("");
      setLocation("");
      setNeededByDate("");
      setReturnDate("");
      setSheetOverride(false);
      router.push("/my-requests");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t("submitError"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="catalog-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>{t("title")}</h1>
        </div>
        <button
          id="bundle"
          className="button secondary"
          type="button"
          onClick={() => setSheetOverride(true)}
        >
          {t("bundle")} <span className="count-badge">{bundle.length}</span>
        </button>
      </div>

      <div className="catalog-toolbar">
        <label className="search-field">
          <span className="sr-only">{t("searchLabel")}</span>
          <input
            type="search"
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className="filter-select"
          aria-label={t("filterLabel")}
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value as "all" | "serialized" | "bulk")
          }
        >
          <option value="all">{t("allTypes")}</option>
          <option value="serialized">{t("serialized")}</option>
          <option value="bulk">{t("bulkPieces")}</option>
        </select>
      </div>

      {catalogError && (
        <p className="form-error" role="alert">
          {catalogError}
        </p>
      )}
      {catalogLoading ? (
        <p role="status">{t("loading")}</p>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2>{t("noResults")}</h2>
          <p>
            {catalogResources.length === 0
              ? t("emptyCatalog")
              : t("changeFilters")}
          </p>
        </div>
      ) : (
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
                addToBundle(resource, quantities[resource.id] ?? 1);
                setQuantities((current) => ({ ...current, [resource.id]: 1 }));
              }}
            />
          ))}
        </div>
      )}

      {sheetOpen && (
        <>
          <button
            className="sheet-backdrop"
            type="button"
            aria-label={t("closeBundle")}
            onClick={() => setSheetOverride(false)}
          />
          <aside className="bundle-sheet" aria-label={t("requestBundle")}>
            <div className="sheet-header">
              <div>
                <p className="eyebrow">{t("draftRequest")}</p>
                <h2>{t("requestBundle")}</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label={t("close")}
                onClick={() => setSheetOverride(false)}
              >
                x
              </button>
            </div>

            <form className="bundle-form" onSubmit={handleSubmit}>
              <div className="bundle-items">
                {bundle.length === 0 ? (
                  <div className="empty-state compact">
                    <h3>{t("bundleEmpty")}</h3>
                    <p>{t("bundleEmptyHint")}</p>
                  </div>
                ) : (
                  bundle.map((item) => (
                    <div className="bundle-item" key={item.resourceModelId}>
                      <div className="bundle-item-copy">
                        <strong>{item.name}</strong>
                        <span>
                          {item.trackingType === "serialized"
                            ? t("serializedUnits")
                            : t("individualPieces")}
                        </span>
                      </div>
                      <div className="quantity-control">
                        <button
                          type="button"
                          aria-label={t("decreaseQuantity", { name: item.name })}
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
                          aria-label={t("quantityFor", { name: item.name })}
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
                          aria-label={t("increaseQuantity", { name: item.name })}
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
                          {t("remove")}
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
                  {t("clearBundle")}
                </button>
              )}

              <div className="form-fields">
                <label>
                  {t("purpose")} <span aria-hidden="true">*</span>
                  <textarea
                    required
                    value={purpose}
                    onChange={(event) => setPurpose(event.target.value)}
                    placeholder={t("purposePlaceholder")}
                  />
                </label>
                <label>
                  {t("location")} <span aria-hidden="true">*</span>
                  <input
                    required
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder={t("locationPlaceholder")}
                  />
                </label>
                <div className="date-fields">
                  <label>
                    {t("neededBy")} <span aria-hidden="true">*</span>
                    <input
                      required
                      type="date"
                      value={neededByDate}
                      onChange={(event) => setNeededByDate(event.target.value)}
                    />
                  </label>
                  <label>
                    {t("returnDate")} <span aria-hidden="true">*</span>
                    <input
                      required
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
                disabled={bundle.length === 0 || submitting}
              >
                {submitting ? t("submitting") : t("submitRequest")}
              </button>
            </form>
          </aside>
        </>
      )}
    </div>
  );
}

function mapCatalogResource(resource: ResourceWithStockResponse): ResourceModel {
  const trackingType =
    resource.trackingType === "SERIALIZED" ? "serialized" : "bulk";
  const availableCount =
    resource.trackingType === "SERIALIZED"
      ? resource.stock.availableUnits
      : resource.stock.totalQuantity;

  return {
    id: String(resource.resourceModelId),
    name: resource.name,
    description: resource.description,
    trackingType,
    lowQuantityThreshold: resource.lowQuantityThreshold,
    availableCount,
    isLowStock: resource.stock.isLowStock,
  };
}

function subscribeToHashChange(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function isBundleHash() {
  return window.location.hash === "#bundle";
}

type AddedFeedback = {
  quantity: number;
  name: string;
  trackingType: "serialized" | "bulk";
};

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
  const t = useTranslations("catalog");
  const tResourceDetail = useTranslations("resourceDetail");
  const tCommon = useTranslations("common");
  const [addedFeedback, setAddedFeedback] = useState<AddedFeedback | null>(
    null,
  );
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addedMessage = addedFeedback
    ? t("addedFeedback", {
        quantity: addedFeedback.quantity,
        unit:
          addedFeedback.trackingType === "bulk"
            ? t("bulkUnit")
            : t(addedFeedback.quantity === 1 ? "unitSingular" : "unitPlural"),
        name: addedFeedback.name,
      })
    : "";
  const isLowStock =
    resource.isLowStock ??
    resource.availableCount <= (resource.lowQuantityThreshold ?? 5);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  function handleAdd() {
    onAdd();
    setAddedFeedback({
      quantity,
      name: resource.name,
      trackingType: resource.trackingType,
    });
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setAddedFeedback(null), 3000);
  }

  return (
    <article className="resource-card">
      <div className="resource-card-top">
        <span className={`tracking-badge ${resource.trackingType}`}>
          {resource.trackingType === "serialized"
            ? t("serialized")
            : tCommon("bulk")}
        </span>
        <span
          className={
            isLowStock ? "availability low" : "availability"
          }
        >
          {t("available", { count: resource.availableCount })}
        </span>
      </div>
      <div>
        <h2>
          <Link href={`/catalog/${resource.id}`}>{resource.name}</Link>
        </h2>
        <p>{resource.description}</p>
        <Link className="text-button" href={`/catalog/${resource.id}`}>
          {tResourceDetail("viewDetails")}
        </Link>
      </div>
      <div className="resource-actions">
        <label>
          {t("quantity")}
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
        <button
          className="button primary"
          type="button"
          onClick={handleAdd}
          disabled={resource.availableCount < 1}
        >
          {t("addToBundle")}
        </button>
      </div>
      <p className="add-feedback" role="status" aria-live="polite">
        {addedMessage}
      </p>
      <p className="tracking-note">
        {resource.trackingType === "serialized"
          ? t("trackingNoteSerialized")
          : t("trackingNoteBulk")}
      </p>
    </article>
  );
}
