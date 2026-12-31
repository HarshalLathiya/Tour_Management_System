"use client";

import { useState } from "react";
import { useAction } from "@/hooks/use-api";
import { Modal } from "./Modal";

interface ConfirmButtonProps {
  children: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  success?: string;
  className?: string;
  destructive?: boolean;
  /** Needed when the button shows only an icon. */
  label?: string;
}

/** A button for actions that are hard to undo. */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  success,
  className = "btn-outline",
  destructive,
  label,
}: ConfirmButtonProps) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useAction();

  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={() => setOpen(true)}>
        {children}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} description={description}>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
            Keep as is
          </button>
          <button
            type="button"
            className={destructive ? "btn-destructive" : "btn-primary"}
            disabled={busy}
            onClick={async () => {
              if (await run(onConfirm, success)) setOpen(false);
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </Modal>
    </>
  );
}
