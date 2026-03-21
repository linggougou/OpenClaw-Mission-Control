import {
  ConsoleStreamEventSchema,
  type ConsoleStreamScope
} from "@openclaw-mission-control/shared";
import { useEffect, useRef, useState } from "react";
import type { SessionStreamState } from "../console-types";

type UseConsoleStreamOptions = {
  enabled: boolean;
  onRefreshSignal?: (scopes: ConsoleStreamScope[]) => void;
};

export function useConsoleStream({
  enabled,
  onRefreshSignal
}: UseConsoleStreamOptions) {
  const [streamState, setStreamState] = useState<SessionStreamState>("offline");
  const [lastSignalAt, setLastSignalAt] = useState<number | null>(null);
  const [lastSignalScopes, setLastSignalScopes] = useState<ConsoleStreamScope[]>([]);
  const onRefreshSignalRef = useRef(onRefreshSignal);

  useEffect(() => {
    onRefreshSignalRef.current = onRefreshSignal;
  }, [onRefreshSignal]);

  useEffect(() => {
    if (!enabled) {
      setStreamState("offline");
      setLastSignalScopes([]);
      return;
    }

    let isCancelled = false;
    const stream = new EventSource("/api/console/stream");

    setStreamState("connecting");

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
        const parsed = ConsoleStreamEventSchema.safeParse(JSON.parse(event.data));

        if (!parsed.success) {
          setStreamState("fallback");
          return;
        }

        const payload = parsed.data;

        if (payload.type === "stream-status") {
          setStreamState(payload.state);
          return;
        }

        if (payload.type === "refresh") {
          setLastSignalAt(Date.now());
          setLastSignalScopes(payload.scopes);
          onRefreshSignalRef.current?.(payload.scopes);
          return;
        }

        setStreamState("fallback");
      } catch {
        setStreamState("fallback");
      }
    };

    stream.onerror = () => {
      if (!isCancelled) {
        setStreamState("connecting");
      }
    };

    return () => {
      isCancelled = true;
      stream.close();
      setStreamState("offline");
    };
  }, [enabled]);

  return {
    streamState,
    lastSignalAt,
    lastSignalScopes
  };
}
