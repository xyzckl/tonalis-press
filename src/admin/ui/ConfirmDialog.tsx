import React, { useEffect, useId, useRef, useState } from "react";
import type { IconName } from "../../shared/icons";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";

export type ConfirmDialogTone = "primary" | "error";

export interface ConfirmDialogOptions {
  title: string;
  description: string;
  tone?: ConfirmDialogTone;
  iconName?: Exclude<IconName, "menu_morph">;
  impactTitle?: string;
  impactItems?: string[];
  note?: string;
  requireCheckLabel?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmLoadingLabel?: string;
}

export interface ConfirmDialogProps extends ConfirmDialogOptions {
  open: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([aria-hidden="true"])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Reusable MD3 accessible confirmation modal replacing browser native confirm dialogs.
 * Supports primary & error tones, impact bullet lists, optional high-risk checkbox gate,
 * Escape / backdrop dismissal, focus trap, and loading lock.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  tone = "primary",
  iconName,
  impactTitle,
  impactItems,
  note,
  requireCheckLabel,
  confirmLabel,
  cancelLabel = "取消",
  confirmLoadingLabel = "正在处理...",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const checkId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [checked, setChecked] = useState(false);

  const isError = tone === "error";
  const resolvedIcon: Exclude<IconName, "menu_morph"> =
    iconName ?? (isError ? "warning" : "help_circle");
  const resolvedConfirmLabel = confirmLabel ?? (isError ? "确认执行" : "确认");
  const resolvedImpactTitle =
    impactTitle ?? (isError ? "此操作会影响以下内容" : "变更影响说明");
  const filteredImpact = (impactItems ?? []).filter((item) => item.trim().length > 0);
  const requiresCheck = Boolean(requireCheckLabel && requireCheckLabel.trim().length > 0);
  const confirmDisabled = loading || (requiresCheck && !checked);

  // Reset confirmation gate whenever dialog reopens or payload changes.
  useEffect(() => {
    setChecked(false);
  }, [open, title, requireCheckLabel]);

  // Move focus inside dialog when opened and restore previous focus when closed.
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.requestAnimationFrame(() => {
      if (isError) {
        cancelBtnRef.current?.focus();
      } else if (requiresCheck) {
        dialogRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      previousFocusRef.current?.focus();
    };
  }, [open, isError, requiresCheck]);

  // Escape dismissal and keyboard focus trap within dialog.
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!loading) {
          event.preventDefault();
          onCancel();
        }
        return;
      }

      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="adm-modal-backdrop adm-confirm-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`adm-modal-dialog adm-confirm-dialog adm-confirm-dialog--${tone}`}
      >
        <div className="adm-confirm-header">
          <span
            className={`adm-confirm-icon adm-confirm-icon--${tone}`}
            aria-hidden="true"
          >
            <MaterialIcon name={resolvedIcon} size={22} />
          </span>
          <div className="adm-confirm-heading">
            <h3 id={titleId} className="adm-confirm-title">
              {title}
            </h3>
            <p id={descId} className="adm-confirm-desc">
              {description}
            </p>
          </div>
          <button
            type="button"
            className="adm-confirm-close"
            disabled={loading}
            aria-label="关闭确认窗口"
            onClick={() => {
              triggerHaptic("tap");
              onCancel();
            }}
          >
            <MaterialIcon name="close" size={18} />
          </button>
        </div>

        <div className="adm-confirm-body">
          {filteredImpact.length > 0 ? (
            <div
              className={`adm-confirm-impact adm-confirm-impact--${tone}`}
              role="region"
              aria-label={resolvedImpactTitle}
            >
              <div className="adm-confirm-impact-title">
                <MaterialIcon name={isError ? "warning" : "info"} size={16} />
                <span>{resolvedImpactTitle}</span>
              </div>
              <ul className="adm-confirm-impact-list">
                {filteredImpact.map((item, idx) => (
                  <li key={`impact-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {note ? (
            <p className="adm-confirm-note">
              <MaterialIcon name="info" size={15} />
              <span>{note}</span>
            </p>
          ) : null}

          {requiresCheck ? (
            <label
              htmlFor={checkId}
              className={`adm-confirm-check${isError ? " adm-confirm-check--error" : ""}`}
            >
              <input
                id={checkId}
                type="checkbox"
                checked={checked}
                disabled={loading}
                onChange={(event) => {
                  triggerHaptic("switch");
                  setChecked(event.target.checked);
                }}
              />
              <span>{requireCheckLabel}</span>
            </label>
          ) : null}
        </div>

        <div className="adm-confirm-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="tp-btn tp-btn--outlined tp-btn--sm"
            disabled={loading}
            onClick={() => {
              triggerHaptic("tap");
              onCancel();
            }}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`tp-btn ${isError ? "tp-btn--destructive" : "tp-btn--filled"} tp-btn--sm`}
            disabled={confirmDisabled}
            onClick={() => {
              triggerHaptic("tap");
              void onConfirm();
            }}
          >
            {loading ? (
              <>
                <MaterialIcon name="loader" size={16} />
                <span>{confirmLoadingLabel}</span>
              </>
            ) : (
              <>
                <MaterialIcon name={isError ? "warning" : "check_circle"} size={16} />
                <span>{resolvedConfirmLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
