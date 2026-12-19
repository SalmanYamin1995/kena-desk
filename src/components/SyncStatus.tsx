"use client";

import { useState } from "react";
import { useSync } from "@/store/sync";
import { AttentionDialog } from "./AttentionDialog";

export function SyncStatus() {
  const { state, waiting, attention, setSetupOpen } = useSync();
  const [open, setOpen] = useState(false);

  const [text, dot] = attention.length
    ? [`${attention.length} need attention`, "bg-red-600"]
    : state === "setup"
      ? ["Needs setup", "bg-red-600"]
      : state === "offline"
        ? [`Offline · ${waiting} waiting`, "bg-amber-500"]
        : state === null || waiting
          ? ["Sending…", "bg-amber-500"]
          : ["Synced", "bg-emerald-500"];
  const action = attention.length ? () => setOpen(true) : state === "setup" ? () => setSetupOpen(true) : null;

  return (
    <>
      <button
        type="button"
        title={text}
        disabled={!action}
        onClick={action ?? undefined}
        className="flex w-full items-center justify-center gap-2 enabled:font-semibold enabled:text-danger enabled:underline lg:justify-start"
      >
        <span className={`size-2 shrink-0 rounded-full ${dot}`} />
        <span className="max-lg:sr-only" aria-live="polite">{text}</span>
      </button>
      {open && <AttentionDialog onClose={() => setOpen(false)} />}
    </>
  );
}
