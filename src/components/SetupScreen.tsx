"use client";

import { useState } from "react";
import { requestSetup, Unreachable } from "@/lib/sync/api";
import { useStore } from "@/store/store";
import { syncNow, useSync } from "@/store/sync";
import { Button } from "./ui";

/** Links this device to a till on the server. `onClose` is offered once it has been set up before. */
export function SetupScreen({ onClose }: { onClose?: () => void }) {
  const code = useStore((s) => s.till?.code);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { ensureDeviceId, finishSetup } = useStore.getState();
      const deviceId = await ensureDeviceId();
      const info = await requestSetup({ key: key.trim(), deviceId });
      await finishSetup(key.trim(), info);
      useSync.setState({ state: null, setupOpen: false });
      void syncNow();
    } catch (e) {
      setError(e instanceof Unreachable ? "Could not reach the server. Setting up needs a connection." : (e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="grid h-dvh place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-lg border border-line bg-card p-5">
        <h1 className="text-lg font-semibold">{code ? `Set up till ${code} again` : "Set up this till"}</h1>
        <p className="text-sm text-muted">
          {code ? "The server no longer accepts this till's key. Sales are still saved here." : "Enter the till key issued on the server."}
        </p>
        <label className="block text-sm font-medium">
          Till key
          <input autoFocus className="field num mt-1 font-normal" value={key} onChange={(e) => setKey(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || !key.trim()}>
          {busy ? "Connecting…" : "Set up"}
        </Button>
        {onClose && <Button className="w-full" onClick={onClose}>Keep selling for now</Button>}
      </form>
    </div>
  );
}
