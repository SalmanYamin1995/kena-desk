"use client";

import { Check, Clock, TriangleAlert } from "lucide-react";
import { useSync } from "@/store/sync";

const LOOK = {
  synced: ["Synced", Check, "text-accent-strong"],
  waiting: ["Not synced", Clock, "text-warn"],
  attention: ["Needs attention", TriangleAlert, "text-danger"],
} as const;

/** Whether the server has this sale, product or shift. `quiet` shows only what is not synced. */
export function SyncMark({ id, quiet }: { id: string; quiet?: boolean }) {
  const mark = useSync((s): keyof typeof LOOK | null => (s.marks ? (s.marks[id] ?? "synced") : null));
  if (!mark || (quiet && mark === "synced")) return null;
  const [label, Icon, tone] = LOOK[mark];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${tone}`}>
      <Icon size={13} aria-hidden /> {label}
    </span>
  );
}
