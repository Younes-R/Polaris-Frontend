"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ApiError, apiClient, type ResourceModelResponse } from "@/lib/api";
import { useAuth } from "@/app/auth-provider";

type ResourceDetailState =
  | { resourceId: string; status: "loading" }
  | { resourceId: string; status: "not-found" }
  | { resourceId: string; status: "error" }
  | {
      resourceId: string;
      status: "loaded";
      resource: ResourceModelResponse;
    };

export default function ResourceDetailPage() {
  const t = useTranslations("resourceDetail");

  return (
    <Suspense
      fallback={
        <main className="catalog-page">
          <p role="status">{t("loadingResource")}</p>
        </main>
      }
    >
      <ResourceDetailContent />
    </Suspense>
  );
}

function ResourceDetailContent() {
  const { resourceId } = useParams<{ resourceId: string }>();
  const { role } = useAuth();
  const t = useTranslations("resourceDetail");
  const tCatalog = useTranslations("catalog");
  const tStatus = useTranslations("statuses");
  const format = useFormatter();
  const [retryKey, setRetryKey] = useState(0);
  const [detail, setDetail] = useState<ResourceDetailState>({
    resourceId: "",
    status: "loading",
  });
  const parsedResourceId = Number(resourceId);
  const isValidResourceId =
    /^\d+$/.test(resourceId) &&
    Number.isSafeInteger(parsedResourceId) &&
    parsedResourceId > 0;

  useEffect(() => {
    if (!isValidResourceId) return;
    const controller = new AbortController();

    apiClient.resources
      .getResourceById(parsedResourceId, controller.signal)
      .then((resource) => {
        if (controller.signal.aborted) return;
        setDetail({ resourceId, status: "loaded", resource });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDetail({
          resourceId,
          status:
            error instanceof ApiError && error.status === 404
              ? "not-found"
              : "error",
        });
      });

    return () => controller.abort();
  }, [isValidResourceId, parsedResourceId, resourceId, retryKey]);

  const currentDetail =
    detail.resourceId === resourceId
      ? detail
      : { resourceId, status: "loading" as const };

  if (!isValidResourceId || currentDetail.status === "not-found") {
    return (
      <main className="catalog-page">
        <div className="empty-state">
          <h1>{t("resourceNotFoundTitle")}</h1>
          <p>{t("resourceNotFoundMessage")}</p>
          <Link className="button primary" href="/catalog">
            {t("backToCatalog")}
          </Link>
        </div>
      </main>
    );
  }

  if (currentDetail.status === "error") {
    return (
      <main className="catalog-page">
        <div className="empty-state">
          <h1>{t("resourceLoadError")}</h1>
          <div className="acquisition-form-actions">
            <button
              className="button primary"
              type="button"
              onClick={() => {
                setDetail({ resourceId, status: "loading" });
                setRetryKey((current) => current + 1);
              }}
            >
              {t("retry")}
            </button>
            <Link className="button secondary" href="/catalog">
              {t("backToCatalog")}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (currentDetail.status !== "loaded") {
    return (
      <main className="catalog-page">
        <p role="status">{t("loadingResource")}</p>
      </main>
    );
  }

  const { resource } = currentDetail;
  const hasStockDetails =
    resource.serialiazedStocks !== undefined ||
    resource.bulkStocks !== undefined;
  const hasStock =
    (resource.serialiazedStocks?.length ?? 0) > 0 ||
    (resource.bulkStocks?.length ?? 0) > 0;
  const createdAt = resource.createdAt ? new Date(resource.createdAt) : null;

  return (
    <main className="catalog-page">
      <div className="page-heading">
        <div>
          <h1>{resource.name}</h1>
        </div>
        <Link className="button secondary" href="/catalog">
          {t("backToCatalog")}
        </Link>
      </div>

      <article className="inventory-card">
        <div className="inventory-card-header">
          <div>
            <span
              className={`tracking-badge ${resource.trackingType.toLowerCase()}`}
            >
              {resource.trackingType === "SERIALIZED"
                ? tCatalog("serialized")
                : tCatalog("bulkPieces")}
            </span>
            <h2>{t("descriptionLabel")}</h2>
          </div>
        </div>
        <p>{resource.description}</p>
        <div className="acquisition-details">
          <span>
            {t("trackingTypeLabel")}:{" "}
            <strong>
              {resource.trackingType === "SERIALIZED"
                ? tCatalog("serialized")
                : tCatalog("bulkPieces")}
            </strong>
          </span>
          {role === "ADMIN" && (
            <span>
              {t("lowStockThresholdLabel")}:{" "}
              <strong>{format.number(resource.lowQuantityThreshold)}</strong>
            </span>
          )}
          {createdAt && !Number.isNaN(createdAt.getTime()) && (
            <span>
              {t("createdAtLabel")}:{" "}
              <strong>
                {format.dateTime(createdAt, { dateStyle: "medium" })}
              </strong>
            </span>
          )}
        </div>
      </article>

      {hasStockDetails && (
        <section className="inventory-card">
          <div className="inventory-card-header">
            <h2>{t("stockDetailsTitle")}</h2>
          </div>
          {!hasStock ? (
            <p className="inventory-empty">{t("noStockAvailable")}</p>
          ) : (
            <>
              {resource.serialiazedStocks &&
                resource.serialiazedStocks.length > 0 && (
                  <div className="unit-list">
                    {resource.serialiazedStocks.map((stock) => (
                      <div
                        className="unit-row"
                        key={stock.serialiazedStockId}
                      >
                        <div>
                          <strong>
                            {t("serialNumberLabel")}: {stock.serialNumber}
                          </strong>
                          <span>
                            {t("locationLabel")}: {stock.location}
                          </span>
                        </div>
                        <span
                          className={`unit-state ${stock.state.toLowerCase()}`}
                        >
                          {t("stateLabel")}: {tStatus(stockStateKey(stock.state))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              {resource.bulkStocks && resource.bulkStocks.length > 0 && (
                <div className="bulk-stock-list">
                  {resource.bulkStocks.map((stock) => (
                    <div className="bulk-stock-row" key={stock.bulkStockId}>
                      <div>
                        {stock.serialNumber && (
                          <strong>
                            {t("serialNumberLabel")}: {stock.serialNumber}
                          </strong>
                        )}
                        <span>
                          {t("locationLabel")}: {stock.location}
                        </span>
                      </div>
                      <strong>
                        {t("quantityLabel")}:{" "}
                        {format.number(stock.quantity)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

function stockStateKey(state: "IN_SERVICE" | "OUT_OF_SERVICE" | "IN_MAINTENANCE") {
  switch (state) {
    case "IN_SERVICE":
      return "inService";
    case "OUT_OF_SERVICE":
      return "outOfService";
    case "IN_MAINTENANCE":
      return "inMaintenance";
  }
}
