import {
  SessionStreamEventSchema,
  type SessionStreamEvent
} from "@openclaw-mission-control/shared";
import { useEffect, useRef, useState } from "react";
import type { SessionStreamState } from "../console-types";

type UseSessionStreamOptions = {
  sessionId: string | null;
  onEvent?: (event: SessionStreamEvent) => void;
};

export function useSessionStream({
  sessionId,
  onEvent
}: UseSessionStreamOptions) {
  const [streamState, setStreamState] = useState<SessionStreamState>("offline");
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!sessionId) {
      setStreamState("offline");
      return;
    }

    setStreamState("connecting");

    const stream = new EventSource(`/api/sessions/${sessionId}/stream`);

    stream.onopen = () => {
      setStreamState("connecting");
    };

    stream.onmessage = (event) => {
      try {
        const parsed = SessionStreamEventSchema.safeParse(JSON.parse(event.data));

        if (!parsed.success) {
          setStreamState("fallback");
          return;
        }

        if (parsed.data.type === "stream-status") {
          setStreamState(parsed.data.state);
          return;
        }

        if (parsed.data.type === "error") {
          setStreamState("fallback");
        }

        onEventRef.current?.(parsed.data);
      } catch {
        setStreamState("fallback");
      }
    };

    stream.onerror = () => {
      setStreamState("connecting");
    };

    return () => {
      stream.close();
      setStreamState("offline");
    };
  }, [sessionId]);

  return { streamState };
}
