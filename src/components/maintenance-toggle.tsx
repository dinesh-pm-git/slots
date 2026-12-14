"use client";

import { useEffect, useState } from "react";

import { HOLD_CHANGED_EVENT } from "@/components/schedule-board";

type HoldState = { locked: boolean; label: string };

/**
 * Controller-only control for the candidate Maintenance hold. While locked,
 * candidates see the held block as fully booked with the waiting list on offer.
 */
export default function MaintenanceToggle() {
  const [hold, setHold] = useState<HoldState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/hold", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: HoldState) => {
        if (!cancelled) setHold(data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not read the Maintenance setting.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle() {
    if (!hold) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/hold", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ locked: !hold.locked }),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Could not change the Maintenance setting.");
      return;
    }
    setHold({ locked: result.locked, label: result.label });
    window.dispatchEvent(new Event(HOLD_CHANGED_EVENT));
  }

  if (!hold) return null;

  return (
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-3 pt-3 sm:px-4">
      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-900 uppercase">
        Maintenance
      </span>
      <p className="text-sm text-slate-700">
        {hold.label} is {hold.locked ? "held" : "open"} for candidates
        {hold.locked ? " and shows as fully booked." : "."}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
      >
        {hold.locked ? "Unlock" : "Lock"} {hold.label}
      </button>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
