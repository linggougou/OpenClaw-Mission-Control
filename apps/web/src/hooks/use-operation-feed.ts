import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { getOperations } from "../api";
import type {
  OperationDetail,
  OperationStatusFilter,
  OperationTypeFilter,
  PaginationMeta
} from "../console-types";

type UseOperationFeedOptions = {
  page: number;
  pageSize?: number;
  type: OperationTypeFilter;
  status: OperationStatusFilter;
  query: string;
  agentId: string;
  syncPage: Dispatch<SetStateAction<number>>;
};

const initialPagination: PaginationMeta = {
  page: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 1
};

export function useOperationFeed({
  page,
  pageSize = 10,
  type,
  status,
  query,
  agentId,
  syncPage
}: UseOperationFeedOptions) {
  const [operationEvents, setOperationEvents] = useState<OperationDetail[]>([]);
  const [operationPagination, setOperationPagination] =
    useState<PaginationMeta>(initialPagination);
  const [isLoadingOperationPage, setIsLoadingOperationPage] = useState(false);

  async function loadOperationFeed(options?: { silent?: boolean }) {
    if (!options?.silent) {
      setIsLoadingOperationPage(true);
    }

    try {
      const response = await getOperations({
        page,
        pageSize,
        type,
        status,
        ...(query.trim() ? { query: query.trim() } : {}),
        ...(agentId !== "all" ? { agentId } : {})
      });

      setOperationEvents(response.items);
      setOperationPagination(response.pagination);
      syncPage((current) =>
        current === response.pagination.page ? current : response.pagination.page
      );
      return response;
    } finally {
      if (!options?.silent) {
        setIsLoadingOperationPage(false);
      }
    }
  }

  useEffect(() => {
    void loadOperationFeed();
  }, [agentId, page, pageSize, query, status, type]);

  return {
    operationEvents,
    operationPagination,
    isLoadingOperationPage,
    loadOperationFeed
  };
}
