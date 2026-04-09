import type { ReactNode } from "react";
import type { ProductViewKey } from "./console-types";

type ConsoleTopbarActionsProps = {
  activeView: ProductViewKey;
  setActiveView: (view: ProductViewKey) => void;
  setMemorySearchQuery: (value: string) => void;
  onSearchMemoryReset: () => void;
  onRefreshDocsMemory: () => void;
  onOpenArchive: () => void;
};

export function ConsoleTopbarActions({
  activeView,
  setActiveView,
  setMemorySearchQuery,
  onSearchMemoryReset,
  onRefreshDocsMemory,
  onOpenArchive
}: ConsoleTopbarActionsProps): ReactNode {
  if (activeView === "today") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={onOpenArchive}
          type="button"
        >
          查看归档
        </button>
        <button
          className="action-button primary"
          onClick={() => setActiveView("search")}
          type="button"
        >
          打开检索
        </button>
        <button
          className="action-button ghost"
          onClick={() => setActiveView("system")}
          type="button"
        >
          接入与系统
        </button>
      </>
    );
  }

  if (activeView === "archive") {
    return (
      <>
        <button
          className="action-button primary"
          onClick={() => setActiveView("today")}
          type="button"
        >
          返回今日
        </button>
        <button
          className="action-button secondary"
          onClick={() => setActiveView("search")}
          type="button"
        >
          打开检索
        </button>
        <button
          className="action-button ghost"
          onClick={() => setActiveView("system")}
          type="button"
        >
          接入与系统
        </button>
      </>
    );
  }

  if (activeView === "search") {
    return (
      <>
        <button
          className="action-button secondary"
          onClick={() => {
            setMemorySearchQuery("");
            onSearchMemoryReset();
          }}
          type="button"
        >
          清空检索
        </button>
        <button
          className="action-button primary"
          onClick={onOpenArchive}
          type="button"
        >
          查看归档
        </button>
        <button
          className="action-button ghost"
          onClick={() => setActiveView("system")}
          type="button"
        >
          接入与系统
        </button>
      </>
    );
  }

  return (
    <>
      <button
        className="action-button primary"
        onClick={() => setActiveView("today")}
        type="button"
      >
        返回今日
      </button>
      <button
        className="action-button secondary"
        onClick={onOpenArchive}
        type="button"
      >
        归档
      </button>
      <button
        className="action-button secondary"
        onClick={() => setActiveView("search")}
        type="button"
      >
        检索
      </button>
      <button
        className="action-button ghost"
        onClick={() => void onRefreshDocsMemory()}
        type="button"
      >
        刷新接线
      </button>
    </>
  );
}
