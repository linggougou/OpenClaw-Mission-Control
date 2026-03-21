import { useEffect, useState } from "react";
import type {
  AuditKindFilter,
  AuditResultFilter,
  OperationStatusFilter,
  OperationTypeFilter,
  PaginationMeta,
  StatusFilter
} from "../console-types";

export function useConsoleFilters() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [auditKindFilter, setAuditKindFilter] = useState<AuditKindFilter>("all");
  const [auditResultFilter, setAuditResultFilter] =
    useState<AuditResultFilter>("all");
  const [auditTargetQuery, setAuditTargetQuery] = useState("");
  const [logAgentFilter, setLogAgentFilter] = useState("all");
  const [auditPage, setAuditPage] = useState(1);
  const [operationTypeFilter, setOperationTypeFilter] =
    useState<OperationTypeFilter>("all");
  const [operationStatusFilter, setOperationStatusFilter] =
    useState<OperationStatusFilter>("all");
  const [operationQuery, setOperationQuery] = useState("");
  const [operationPage, setOperationPage] = useState(1);

  useEffect(() => {
    setAuditPage(1);
  }, [auditKindFilter, auditResultFilter, auditTargetQuery, logAgentFilter]);

  useEffect(() => {
    setOperationPage(1);
  }, [operationTypeFilter, operationStatusFilter, operationQuery, logAgentFilter]);

  const goPrevAuditPage = () => {
    setAuditPage((current) => Math.max(1, current - 1));
  };

  const goNextAuditPage = (pagination: Pick<PaginationMeta, "totalPages">) => {
    setAuditPage((current) => Math.min(pagination.totalPages, current + 1));
  };

  const goPrevOperationPage = () => {
    setOperationPage((current) => Math.max(1, current - 1));
  };

  const goNextOperationPage = (pagination: Pick<PaginationMeta, "totalPages">) => {
    setOperationPage((current) => Math.min(pagination.totalPages, current + 1));
  };

  return {
    statusFilter,
    setStatusFilter,
    auditKindFilter,
    setAuditKindFilter,
    auditResultFilter,
    setAuditResultFilter,
    auditTargetQuery,
    setAuditTargetQuery,
    logAgentFilter,
    setLogAgentFilter,
    auditPage,
    setAuditPage,
    operationTypeFilter,
    setOperationTypeFilter,
    operationStatusFilter,
    setOperationStatusFilter,
    operationQuery,
    setOperationQuery,
    operationPage,
    setOperationPage,
    goPrevAuditPage,
    goNextAuditPage,
    goPrevOperationPage,
    goNextOperationPage
  };
}
