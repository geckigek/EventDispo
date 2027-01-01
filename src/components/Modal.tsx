"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** Natives <dialog>: bringt Fokusfalle und Schließen per Escape mit. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-[min(30rem,calc(100vw-2rem))] border border-slate-200 bg-white p-6 text-slate-900 backdrop:bg-black/50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-sm">{children}</div>
    </dialog>
  );
}
