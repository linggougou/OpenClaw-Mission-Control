import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { getAuditEvents } from "../api";
import type {
  AuditEvent,
  AuditKindFilter,
  AuditResultFilter,
  PaginationMeta
} from "../console-types";

type UseAuditFeedOptions = {
  page: number;
  pageSize?: number;
  kind: AuditKindFilter;
  result: AuditResultFilter;
  query: string;
  agentId: string;
  syncPage: Dispatch<SetStateAction<number>>;
};

const initialPagination: PaginationMeta = {
  page: 1,
  pageSize: 12,
  totalItems: 0,
  totalPages: 1
};

export function useAuditFeed({
  page,
  pageSize = 12,
  kind,
  result,
  query,
  agentId,
  syncPage
}: UseAuditFeedOptions) {
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditPagination, setAuditPagination] =
    useState<PaginationMeta>(initialPagination);
  const [isLoadingAuditPage, setIsLoadingAuditPage] = useState(false);

  async function loadAuditTimeline(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingAuditPage(true);
    }

    try {
      const response = await getAuditEvents({
        page,
        pageSize,
        kind,
        result,
        ...(query.trim() ? { query: query.trim() } : {}),
        ...(agentId !== "all" ? { agentId } : {})
      });

      setAuditEvents(response.items);
      setAuditPagination(response.pagination);
      syncPage((current) =>
        current === response.pagination.page ? current : response.pagination.page
      );
      return response;
    } finally {
      if (!options?.silent) {
        setIsLoadingAuditPage(false);
      }
    }
  }

  useEffect(() => {
    void loadAuditTimeline();
  }, [agentId, kind, page, pageSize, query, result]);

  return {
    auditEvents,
    auditPagination,
    isLoadingAuditPage,
    loadAuditTimeline
  };
}
