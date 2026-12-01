"use client";

import { useEffect, useId, useRef } from "react";
import { AlertTriangle } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleClose() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const val = dialog.returnValue;
    dialog.returnValue = "";
    if (val === "confirm") {
      onConfirm();
    } else {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-xl border border-border bg-white p-6 text-foreground shadow-xl"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            destructive ? "bg-red-50 text-destructive" : "bg-amber-50 text-accent"
          }`}
        >
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 id={titleId} className="text-base font-bold text-foreground">
            {title}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>

      <form method="dialog" className="mt-5 flex justify-end gap-2">
        <button
          type="submit"
          value="cancel"
          autoFocus
          className="cursor-pointer rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
        >
          Cancel
        </button>
        <button
          type="submit"
          value="confirm"
          className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 ${
            destructive
              ? "bg-destructive hover:bg-red-700 focus:ring-destructive"
              : "bg-primary hover:bg-blue-800 focus:ring-primary"
          }`}
        >
          {confirmLabel}
        </button>
      </form>
    </dialog>
  );
}
