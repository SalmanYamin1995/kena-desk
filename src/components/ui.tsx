"use client";

import { useEffect, useRef } from "react";

export function Kbd({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd className={`num rounded border border-current/25 px-1.5 py-0.5 text-[11px] leading-none font-medium opacity-70 ${className}`}>
      {children}
    </kbd>
  );
}

const VARIANTS = {
  primary: "bg-accent-strong text-white hover:bg-ink border-transparent",
  secondary: "bg-card text-ink border-line hover:border-ink",
  danger: "bg-card text-danger border-line hover:border-danger hover:bg-danger-soft",
};

export function Button({
  variant = "secondary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md border px-3.5 text-sm font-medium disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
    />
  );
}

/** The same title bar on every screen: name on the left, that screen's tools on the right. */
export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-card px-4 py-2">
      <h1 className="mr-auto text-lg font-semibold">{title}</h1>
      {children}
    </header>
  );
}

export function Dialog({
  onClose, label, className = "", children, onKeyDown,
}: {
  onClose: () => void;
  label: string;
  className?: string;
  children: React.ReactNode;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDialogElement>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.open) return;
    el.showModal();
    // React focuses autoFocus elements before the dialog opens, so showModal would override it.
    el.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`max-h-[92vh] ${className}`}
      onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      {children}
    </dialog>
  );
}

export function StockDot({ stock, lowStockAt }: { stock: number; lowStockAt: number }) {
  const [color, label] =
    stock <= 0 ? ["bg-red-600", "Out of stock"] : stock <= lowStockAt ? ["bg-amber-500", "Low stock"] : ["bg-emerald-500", "In stock"];
  return <span className={`inline-block size-2 shrink-0 rounded-full ${color}`} role="img" aria-label={label} title={label} />;
}
