"use client";

import Link from "next/link";
import { usePolarisStore } from "../polaris-store";

export default function MyRequestsPage() {
  const { requests, serializedUnits } = usePolarisStore();

  return (
    <div className="requests-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your activity</p>
          <h1>My requests</h1>
        </div>
        <Link className="button secondary" href="/catalog">
          Browse catalog
        </Link>
      </div>

      {requests.length === 0 ? (
        <div className="empty-state">
          <h2>No requests yet</h2>
          <p>Build a bundle in the catalog to submit your first request.</p>
          <Link className="button primary" href="/catalog">
            Browse catalog
          </Link>
        </div>
      ) : (
        <div className="request-list">
          {requests.map((request) => (
            <article className="request-card" key={request.id}>
              <div className="request-header">
                <div>
                  <p className="request-id">{request.id}</p>
                  <h2>{request.purpose}</h2>
                </div>
                <span className={`status-badge ${request.status}`}>
                  {request.status.replace("_", " ")}
                </span>
              </div>
              <div className="request-meta">
                {request.location && <span>Location: {request.location}</span>}
                {request.neededByDate && (
                  <span>
                    Needed by:{" "}
                    {new Date(request.neededByDate).toLocaleDateString()}
                  </span>
                )}
                {request.returnDate && (
                  <span>
                    Return: {new Date(request.returnDate).toLocaleDateString()}
                  </span>
                )}
                <span>
                  Submitted: {new Date(request.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="request-items">
                {request.items.map((item) => (
                  <div className="request-item" key={item.id}>
                    <div>
                      <strong>{item.resourceModelName}</strong>
                      <span>
                        {item.trackingType === "serialized"
                          ? "Serialized"
                          : "Bulk pieces"}
                      </span>
                    </div>
                    <div className="request-item-right">
                      <span>
                        {item.requestedQuantity}{" "}
                        {item.requestedQuantity === 1 ? "unit" : "units"}
                      </span>
                    </div>
                    {item.itemStatus === "approved" &&
                      item.trackingType === "serialized" &&
                      item.assignedUnitIds &&
                      item.assignedUnitIds.length > 0 && (
                        <div className="fulfillment-detail">
                          {item.assignedUnitIds
                            .map((id) => {
                              const unit = serializedUnits.find(
                                (entry) => entry.id === id,
                              );
                              return (
                                <span key={id}>
                                  {unit?.isAssigned
                                    ? "Currently loaned"
                                    : unit
                                      ? "Returned to lab"
                                      : "Unit status unavailable"}
                                  : {unit?.serialNumber ?? id}
                                </span>
                              );
                            })}
                        </div>
                      )}
                    {item.itemStatus === "approved" &&
                      item.trackingType === "bulk" &&
                      item.approvedQuantity !== undefined && (
                        <div className="fulfillment-detail">
                          Approved quantity: {item.approvedQuantity} pieces
                        </div>
                      )}
                    {item.itemStatus === "refused" && item.refusalReason && (
                      <div className="fulfillment-detail">
                        Reason: {item.refusalReason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
