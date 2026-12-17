"use client";

import React, { useEffect, useRef } from "react";

interface KeuanganModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  titleId: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export default function KeuanganModalDialog({
  isOpen,
  onClose,
  titleId,
  maxWidthClass = "max-w-lg",
  children,
}: KeuanganModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
      }}
      className={`m-auto bg-white rounded-2xl border border-slate-200 shadow-xl w-[calc(100%-2rem)] ${maxWidthClass} max-h-[90vh] overflow-y-auto overscroll-contain p-5 backdrop:bg-black/40 backdrop:backdrop-blur-[2px] fixed inset-0`}
    >
      {children}
    </dialog>
  );
}
