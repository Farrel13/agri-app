"use client";

import React, { useEffect, useRef } from "react";

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  titleId?: string;
  ariaLabel?: string;
  maxWidthClass?: string;
  paddingClass?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}

export default function ModalDialog({
  isOpen,
  onClose,
  titleId,
  ariaLabel,
  maxWidthClass = "max-w-lg",
  paddingClass = "p-5",
  closeOnBackdrop = true,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropPressRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-label={!titleId ? ariaLabel : undefined}
      {...(closeOnBackdrop ? ({ closedby: "any" } as Record<string, string>) : {})}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
      }}
      onPointerDown={(e) => {
        if (!closeOnBackdrop) return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        backdropPressRef.current = isOutsideDialog(e, dialog);
      }}
      onPointerUp={(e) => {
        if (!closeOnBackdrop || !backdropPressRef.current) return;
        backdropPressRef.current = false;
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (isOutsideDialog(e, dialog)) {
          onClose();
        }
      }}
      className={`m-auto bg-white rounded-2xl border border-stone-200 shadow-xl w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] ${maxWidthClass} max-h-[90dvh] overflow-y-auto overscroll-contain ${paddingClass} backdrop:bg-black/45 backdrop:backdrop-blur-[2px] fixed inset-0`}
    >
      {isOpen ? children : null}
    </dialog>
  );
}
