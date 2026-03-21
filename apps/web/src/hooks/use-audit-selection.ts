import { useEffect, useState } from "react";
import { getAgentRevisionDetail as requestGetAgentRevisionDetail } from "../api";
import { getAuditEventKey } from "../console-helpers";
import type {
  AgentRevisionDetail,
  AuditEvent,
  AuditKindFilter,
  AuditResultFilter,
  OperationDetail,
  OperationStatusFilter,
  OperationTypeFilter,
  ViewKey
} from "../console-types";

export type AuditOpenOptions = {
  agentId?: string;
  operationId?: string;
  query?: string;
  auditKind?: AuditKindFilter;
  auditResult?: AuditResultFilter;
  operationType?: OperationTypeFilter;
  operationStatus?: OperationStatusFilter;
};

type UseAuditSelectionOptions = {
  auditEvents: AuditEvent[];
  operationEvents: OperationDetail[];
  setLogAgentFilter: (value: string) => void;
  setSelectedAgentId: (agentId: string) => void;
  setAuditKindFilter: (value: AuditKindFilter) => void;
  setAuditResultFilter: (value: AuditResultFilter) => void;
  setOperationTypeFilter: (value: OperationTypeFilter) => void;
  setOperationStatusFilter: (value: OperationStatusFilter) => void;
  setAuditPage: (value: number) => void;
  setOperationPage: (value: number) => void;
  setOperationQuery: (value: string) => void;
  setAuditTargetQuery: (value: string) => void;
  setActiveView: (value: ViewKey) => void;
};

export function useAuditSelection({
  auditEvents,
  operationEvents,
  setLogAgentFilter,
  setSelectedAgentId,
  setAuditKindFilter,
  setAuditResultFilter,
  setOperationTypeFilter,
  setOperationStatusFilter,
  setAuditPage,
  setOperationPage,
  setOperationQuery,
  setAuditTargetQuery,
  setActiveView
}: UseAuditSelectionOptions) {
  const [selectedAuditEventKey, setSelectedAuditEventKey] = useState<string | null>(
    null
  );
  const [selectedOperationId, setSelectedOperationId] = useState<string | null>(null);
  const [selectedRevisionDetail, setSelectedRevisionDetail] =
    useState<AgentRevisionDetail | null>(null);
  const [isLoadingSelectedRevision, setIsLoadingSelectedRevision] = useState(false);
  const [selectedRevisionError, setSelectedRevisionError] = useState<string | null>(
    null
  );

  const selectedAuditEvent =
    auditEvents.find((event) => getAuditEventKey(event) === selectedAuditEventKey) ??
    auditEvents[0] ??
    null;

  useEffect(() => {
    if (auditEvents.length === 0) {
      setSelectedAuditEventKey(null);
      return;
    }

    const hasSelected = auditEvents.some(
      (event) => getAuditEventKey(event) === selectedAuditEventKey
    );

    if (!hasSelected) {
      setSelectedAuditEventKey(getAuditEventKey(auditEvents[0]!));
    }
  }, [auditEvents, selectedAuditEventKey]);

  useEffect(() => {
    if (!selectedAuditEvent?.operationId) {
      return;
    }

    setSelectedOperationId((current) =>
      current === selectedAuditEvent.operationId ? current : selectedAuditEvent.operationId ?? null
    );
  }, [selectedAuditEvent?.operationId]);

  useEffect(() => {
    if (selectedAuditEvent?.operationId) {
      return;
    }

    if (operationEvents.length === 0) {
      setSelectedOperationId(null);
      return;
    }

    const hasSelected = operationEvents.some(
      (operation) => operation.operationId === selectedOperationId
    );

    if (!hasSelected) {
      setSelectedOperationId(operationEvents[0]!.operationId);
    }
  }, [operationEvents, selectedAuditEvent?.operationId, selectedOperationId]);

  const loadSelectedRevisionDetail = (
    agentId: string | null | undefined,
    revisionId: string | null | undefined
  ) => {
    if (!agentId || !revisionId) {
      setSelectedRevisionDetail(null);
      setSelectedRevisionError(null);
      setIsLoadingSelectedRevision(false);
      return;
    }

    let isCancelled = false;
    setSelectedRevisionDetail(null);
    setSelectedRevisionError(null);
    setIsLoadingSelectedRevision(true);

    void requestGetAgentRevisionDetail(agentId, revisionId)
      .then((detail) => {
        if (!isCancelled) {
          setSelectedRevisionDetail(detail);
        }
      })
      .catch((error) => {
        if (!isCancelled) {
          setSelectedRevisionError(
            error instanceof Error ? error.message : "读取修订详情失败。"
          );
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingSelectedRevision(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  };

  const openAuditView = (options?: AuditOpenOptions) => {
    setAuditKindFilter(options?.auditKind ?? "all");
    setAuditResultFilter(options?.auditResult ?? "all");
    setOperationTypeFilter(options?.operationType ?? "all");
    setOperationStatusFilter(options?.operationStatus ?? "all");
    setAuditPage(1);
    setOperationPage(1);

    if (options?.agentId) {
      setLogAgentFilter(options.agentId);
      setSelectedAgentId(options.agentId);
    } else {
      setLogAgentFilter("all");
    }

    if (options?.operationId) {
      const selectedAuditEvent = auditEvents.find(
        (event) => event.operationId === options.operationId
      );
      setSelectedAuditEventKey(
        selectedAuditEvent ? getAuditEventKey(selectedAuditEvent) : null
      );
      setSelectedOperationId(options.operationId);
      setOperationQuery(options.operationId);
      setAuditTargetQuery(options.operationId);
    } else if (options?.query) {
      setSelectedAuditEventKey(null);
      setSelectedOperationId(null);
      setOperationQuery(options.query);
      setAuditTargetQuery(options.query);
    } else {
      setSelectedAuditEventKey(null);
      setSelectedOperationId(null);
      setOperationQuery("");
      setAuditTargetQuery("");
    }

    setActiveView("audit");
  };

  const handleClearAuditFilters = () => {
    setLogAgentFilter("all");
    setAuditKindFilter("all");
    setAuditResultFilter("all");
    setAuditTargetQuery("");
    setOperationTypeFilter("all");
    setOperationStatusFilter("all");
    setOperationQuery("");
  };

  const handleSelectAuditEvent = (eventKey: string, operationId?: string) => {
    setSelectedAuditEventKey(eventKey);

    if (operationId) {
      setSelectedOperationId(operationId);
    }
  };

  const handleSelectOperation = (operationId: string, relatedEventKey?: string) => {
    setSelectedOperationId(operationId);

    if (relatedEventKey) {
      setSelectedAuditEventKey(relatedEventKey);
    }
  };

  return {
    selectedAuditEventKey,
    selectedOperationId,
    selectedRevisionDetail,
    isLoadingSelectedRevision,
    selectedRevisionError,
    selectedAuditEvent,
    setSelectedAuditEventKey,
    setSelectedOperationId,
    loadSelectedRevisionDetail,
    openAuditView,
    handleClearAuditFilters,
    handleSelectAuditEvent,
    handleSelectOperation
  };
}
