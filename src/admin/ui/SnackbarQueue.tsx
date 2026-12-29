import React, { useCallback, useEffect, useRef, useState } from "react";
import type { IconName } from "../../shared/icons";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";

export type AdminSnackbarTone = "info" | "success" | "warning" | "error";

export interface AdminSnackbarAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface AdminSnackbarMessage {
  id: string;
  tone: AdminSnackbarTone;
  message: string;
  detail?: string;
  action?: AdminSnackbarAction;
  /** Auto-dismiss timeout in milliseconds. Ignored when `persistent` is true. */
  durationMs?: number;
  /** Keep visible until dismissed manually. Defaults to true for error messages. */
  persistent?: boolean;
}

export type EnqueueSnackbarInput =
  | string
  | (Omit<AdminSnackbarMessage, "id" | "tone"> & {
      id?: string;
      tone?: AdminSnackbarTone;
    });

export interface UseSnackbarQueueReturn {
  queue: AdminSnackbarMessage[];
  current: AdminSnackbarMessage | null;
  pendingCount: number;
  enqueue: (input: EnqueueSnackbarInput) => string;
  info: (
    message: string,
    options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">,
  ) => string;
  success: (
    message: string,
    options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">,
  ) => string;
  warning: (
    message: string,
    options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">,
  ) => string;
  error: (
    message: string,
    options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">,
  ) => string;
  dismiss: (id?: string) => void;
  clearAll: () => void;
}

export interface AdminSnackbarHostProps {
  messages: AdminSnackbarMessage[];
  onDismiss: (id: string) => void;
  onClearAll?: () => void;
}

const DEFAULT_DURATIONS_MS: Record<AdminSnackbarTone, number> = {
  info: 3200,
  success: 3000,
  warning: 5200,
  error: 6500,
};

const TONE_ICONS: Record<AdminSnackbarTone, Exclude<IconName, "menu_morph">> = {
  info: "info",
  success: "check_circle",
  warning: "warning",
  error: "error",
};

const TONE_ARIA_LABELS: Record<AdminSnackbarTone, string> = {
  info: "提示通知",
  success: "操作成功",
  warning: "注意提醒",
  error: "操作失败提醒",
};

function createSnackbarId(): string {
  return `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Queue-based MD3 notification state manager.
 * Deduplicates consecutive identical messages and preserves important errors until dismissed.
 */
export function useSnackbarQueue(): UseSnackbarQueueReturn {
  const [queue, setQueue] = useState<AdminSnackbarMessage[]>([]);

  const enqueue = useCallback((input: EnqueueSnackbarInput): string => {
    const normalized: AdminSnackbarMessage =
      typeof input === "string"
        ? {
            id: createSnackbarId(),
            tone: "info",
            message: input,
          }
        : {
            id: input.id ?? createSnackbarId(),
            tone: input.tone ?? "info",
            message: input.message,
            detail: input.detail,
            action: input.action,
            durationMs: input.durationMs,
            persistent: input.persistent,
          };

    const trimmedMsg = normalized.message.trim();
    if (!trimmedMsg) return normalized.id;
    normalized.message = trimmedMsg;

    setQueue((prev) => {
      const existing = prev.find(
        (item) =>
          item.tone === normalized.tone &&
          item.message === normalized.message &&
          item.detail === normalized.detail,
      );
      if (existing) return prev;
      return [...prev, normalized];
    });

    return normalized.id;
  }, []);

  const info = useCallback(
    (message: string, options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">) =>
      enqueue({ ...options, tone: "info", message }),
    [enqueue],
  );

  const success = useCallback(
    (message: string, options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">) =>
      enqueue({ ...options, tone: "success", message }),
    [enqueue],
  );

  const warning = useCallback(
    (message: string, options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">) =>
      enqueue({ ...options, tone: "warning", message }),
    [enqueue],
  );

  const error = useCallback(
    (message: string, options?: Omit<AdminSnackbarMessage, "id" | "tone" | "message">) =>
      enqueue({
        persistent: true,
        ...options,
        tone: "error",
        message,
      }),
    [enqueue],
  );

  const dismiss = useCallback((id?: string) => {
    setQueue((prev) => {
      if (prev.length === 0) return prev;
      if (!id) return prev.slice(1);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const clearAll = useCallback(() => {
    setQueue([]);
  }, []);

  return {
    queue,
    current: queue[0] ?? null,
    pendingCount: Math.max(0, queue.length - 1),
    enqueue,
    info,
    success,
    warning,
    error,
    dismiss,
    clearAll,
  };
}

/**
 * Accessible MD3 Snackbar Host rendering the active notification in the queue.
 * - Uses `role="alert"` for errors/warnings and `role="status"` for info/success.
 * - Pauses auto-dismiss while hovered or focused so users never miss Undo/Retry clicks.
 * - Keeps error messages visible until manually dismissed unless `persistent: false`.
 */
export function AdminSnackbarHost({
  messages,
  onDismiss,
  onClearAll,
}: AdminSnackbarHostProps) {
  const active = messages[0] ?? null;
  const pendingCount = Math.max(0, messages.length - 1);
  const [paused, setPaused] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const timerRef = useRef<number | null>(null);

  const activeId = active?.id ?? "";
  const activeTone = active?.tone ?? "info";
  const isPersistent = active
    ? active.persistent ?? active.tone === "error"
    : false;
  const resolvedDurationMs = active
    ? Math.max(
        active.durationMs ?? DEFAULT_DURATIONS_MS[active.tone],
        active.action ? 5500 : 0,
      )
    : 0;

  useEffect(() => {
    setActionBusy(false);
  }, [activeId]);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!active || isPersistent || paused || actionBusy) return;

    timerRef.current = window.setTimeout(() => {
      onDismiss(active.id);
    }, resolvedDurationMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active, activeId, isPersistent, paused, actionBusy, resolvedDurationMs, onDismiss]);

  if (!active) return null;

  const isAssertive = activeTone === "error" || activeTone === "warning";

  const handleRunAction = async () => {
    if (!active.action || actionBusy) return;
    triggerHaptic("tap");
    setActionBusy(true);
    try {
      await active.action.onClick();
      onDismiss(active.id);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="adm-snackbar-host" aria-label="系统消息提醒区域">
      <div
        key={active.id}
        className={`adm-snackbar adm-snackbar--${active.tone}`}
        role={isAssertive ? "alert" : "status"}
        aria-live={isAssertive ? "assertive" : "polite"}
        aria-atomic="true"
        aria-label={TONE_ARIA_LABELS[active.tone]}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
      >
        <span className="adm-snackbar-icon" aria-hidden="true">
          <MaterialIcon name={TONE_ICONS[active.tone]} size={20} />
        </span>

        <div className="adm-snackbar-content">
          <div className="adm-snackbar-message">{active.message}</div>
          {active.detail ? (
            <div className="adm-snackbar-detail">{active.detail}</div>
          ) : null}
          {pendingCount > 0 ? (
            <div className="adm-snackbar-queue-meta">
              <span>队列中还有 {pendingCount} 条提醒</span>
              {onClearAll ? (
                <button
                  type="button"
                  className="adm-snackbar-clear-link"
                  onClick={() => {
                    triggerHaptic("tap");
                    onClearAll();
                  }}
                >
                  全部清空
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="adm-snackbar-actions">
          {active.action ? (
            <button
              type="button"
              className="adm-snackbar-action-btn"
              disabled={actionBusy}
              onClick={() => {
                void handleRunAction();
              }}
            >
              {actionBusy ? "处理中..." : active.action.label}
            </button>
          ) : null}

          <button
            type="button"
            className="adm-snackbar-close-btn"
            aria-label={pendingCount > 0 ? "关闭当前提醒并查看下一条" : "关闭提醒"}
            onClick={() => {
              triggerHaptic("tap");
              onDismiss(active.id);
            }}
          >
            <MaterialIcon name="close" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
