"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Flow3Client } from "../lib/api/flow3.client";
import type {
  CreateResourceEventDto,
  CreateResourceEventResponse,
} from "../lib/api/types";

function generateKey() {
  return crypto.randomUUID();
}

export function useResourceEventDraft(
  client: Flow3Client,
  serializedStockId: number | null,
) {
  const idempotencyKeyRef = useRef<string | null>(null);
  const serializedStockIdRef = useRef<number | null>(null);
  const attemptedPayloadRef = useRef<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (serializedStockIdRef.current === serializedStockId) return;

    serializedStockIdRef.current = serializedStockId;
    idempotencyKeyRef.current =
      serializedStockId === null ? null : generateKey();
    attemptedPayloadRef.current = null;
    setError(null);
  }, [serializedStockId]);

  const resetDraft = useCallback(() => {
    idempotencyKeyRef.current =
      serializedStockId === null ? null : generateKey();
    attemptedPayloadRef.current = null;
    setError(null);
  }, [serializedStockId]);

  const submitEvent = useCallback(
    async (
      dto: CreateResourceEventDto,
    ): Promise<CreateResourceEventResponse> => {
      if (serializedStockId === null) {
        throw new Error("Select a serialized stock item before logging an event.");
      }

      const payload = JSON.stringify(dto);
      if (
        attemptedPayloadRef.current !== null &&
        attemptedPayloadRef.current !== payload
      ) {
        const payloadError = new Error(
          "This event draft changed after a failed submission. Discard it before editing and retrying.",
        );
        setError(payloadError);
        throw payloadError;
      }

      attemptedPayloadRef.current = payload;
      const idempotencyKey =
        idempotencyKeyRef.current ?? generateKey();
      idempotencyKeyRef.current = idempotencyKey;
      setIsSubmitting(true);
      setError(null);

      try {
        const result = await client.logResourceEvent(
          serializedStockId,
          dto,
          idempotencyKey,
        );
        attemptedPayloadRef.current = null;
        idempotencyKeyRef.current = generateKey();
        return result;
      } catch (submissionError) {
        setError(submissionError);
        throw submissionError;
      } finally {
        setIsSubmitting(false);
      }
    },
    [client, serializedStockId],
  );

  return { submitEvent, resetDraft, isSubmitting, error };
}
