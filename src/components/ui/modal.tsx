"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

type ModalProps = { title: string; onClose: () => void; children: ReactNode; side?: boolean };

/**
 * A dialog that is open for as long as it is rendered. The browser's own <dialog> keeps the
 * keyboard inside, closes on Escape and returns focus afterwards.
 */
export function Modal({ title, onClose, children, side = false }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const shape = side
    ? "m-0 h-dvh max-h-none w-[min(88vw,22rem)]"
    : "m-auto max-h-[90dvh] w-[min(92vw,34rem)] rounded-card";
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
      className={`overflow-y-auto bg-white p-0 text-ink ${shape}`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-control hover:bg-crest-tint">
            <X aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
