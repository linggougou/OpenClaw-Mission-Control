import {
  OperationStreamEventSchema,
  type OperationDetail
} from "@openclaw-mission-control/shared";
import { useEffect, useRef, useState } from "react";
import { getOperationDetail as requestGetOperationDetail } from "../api";
import { isTerminalOperationStatus } from "../console-helpers";
import type { OperationStreamState } from "../console-types";

type UseOperationStreamOptions = {
  operationId: string | null;
  invalidPayloadMessage: string;
  parseErrorMessage: string;
  disconnectedMessage: string;
  onTerminalOperation?: (operation: OperationDetail) => void;
};

export function useOperationStream({
  operationId,
  invalidPayloadMessage,
  parseErrorMessage,
  disconnectedMessage,
  onTerminalOperation
}: UseOperationStreamOptions) {
  const [detail, setDetail] = useState<OperationDetail | null>(null);
  const [streamState, setStreamState] = useState<OperationStreamState>("offline");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const onTerminalOperationRef = useRef(onTerminalOperation);

  useEffect(() => {
    onTerminalOperationRef.current = onTerminalOperation;
  }, [onTerminalOperation]);

  useEffect(() => {
    if (!operationId) {
      setDetail(null);
      setStreamState("offline");
      setError(null);
      setIsLoading(false);
      return;
    }

    let isCancelled = false;
    let hasSnapshot = false;

    setDetail(null);
    setError(null);
    setIsLoading(true);
    setStreamState("connecting");

    void requestGetOperationDetail(operationId)
      .then((operation) => {
        if (isCancelled) {
          return;
        }

        hasSnapshot = true;
        setDetail(operation);
        setError(null);
        setIsLoading(false);
      })
      .catch(() => {
        if (isCancelled) {
          return;
        }

        // Keep waiting for the stream path so transient detail read failures do not
        // hide later updates.
      });

    const stream = new EventSource(`/api/operations/${operationId}/stream`);

    stream.onopen = () => {
      if (!isCancelled) {
        setStreamState("connecting");
      }
    };

    stream.onmessage = (event) => {
      if (isCancelled) {
        return;
      }

      try {
        const parsed = OperationStreamEventSchema.safeParse(JSON.parse(event.data));

        if (!parsed.success) {
          setStreamState("fallback");
          setError(invalidPayloadMessage);
          setIsLoading(false);
          return;
        }

        const payload = parsed.data;

        if (payload.type === "stream-status") {
          setStreamState(payload.state);
          if (payload.message) {
            setError(payload.message);
            setIsLoading(false);
          }
          return;
        }

        if (payload.type === "operation") {
          hasSnapshot = true;
          setDetail(payload.operation);
          setError(null);
          setIsLoading(false);

          if (isTerminalOperationStatus(payload.operation.status)) {
            setStreamState("offline");
            stream.close();
            onTerminalOperationRef.current?.(payload.operation);
          }

          return;
        }

        setStreamState("fallback");
        setError(payload.message);
        setIsLoading(false);
      } catch {
        setStreamState("fallback");
        setError(parseErrorMessage);
        setIsLoading(false);
      }
    };

    stream.onerror = () => {
      if (isCancelled) {
        return;
      }

      setStreamState("connecting");

      if (!hasSnapshot) {
        setError(disconnectedMessage);
        setIsLoading(false);
      }
    };

    return () => {
      isCancelled = true;
      stream.close();
      setStreamState("offline");
    };
  }, [
    disconnectedMessage,
    invalidPayloadMessage,
    operationId,
    parseErrorMessage
  ]);

  return {
    detail,
    streamState,
    error,
    isLoading
  };
}
