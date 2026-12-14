"use client";

import { useState } from "react";

import { HELD_LABEL } from "@/lib/hold-hours";
import { longDateLabel } from "@/lib/time";

type Props = {
  date: string;
  /** From the schedule feed; null until it has loaded. */
  locked: boolean | null;
  /** Called after a change, so the grid redraws without waiting a poll. */
  onChanged: () => void;
};

/**
 * Controller-only control for the candidate Maintenance hold on one date.
 * Every day starts locked: candidates see the held hour as fully booked with
 * the waiting list on offer. Unlocking a day seats whoever queued for it.
 */
export default function MaintenanceToggle({ date, locked, onChanged }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<{ date: string; text: string } | null>(null);
  // What this control last set, shown until the feed catches up.
  const [pending, setPending] = useState<{ date: string; locked: boolean } | null>(
    null,
  );

  const shown =
    pending && pending.date === date && pending.locked !== locked
      ? pending.locked
      : locked;

  async function toggle() {
    if (shown === null) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const response = await fetch("/api/hold", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, locked: !shown }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? "Could not change the Maintenance setting.");
        return;
      }
      setPending({ date, locked: result.locked });
      if (result.seated) {
        const placed = result.seated.placed.length;
        const left = result.seated.leftWaiting;
        setNote({
          date,
          text:
            placed === 0 && left === 0
              ? "Nobody was waiting on that hour."
              : `Seated ${placed} from the waiting list` +
                (left > 0 ? `; ${left} still waiting (no panel free).` : "."),
        });
      }
      onChanged();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (shown === null) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2">
      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-900 uppercase">
        Maintenance
      </span>
      <p className="text-sm text-slate-700">
        {HELD_LABEL} on {longDateLabel(date)} is{" "}
        <span className="font-semibold">{shown ? "held" : "open"}</span> for
        candidates{shown ? " and shows as fully booked." : "."}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
      >
        {busy ? "Saving..." : `${shown ? "Unlock" : "Lock"} this day`}
      </button>
      {note && note.date === date ? (
        <p className="text-sm text-emerald-700">{note.text}</p>
      ) : null}
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
