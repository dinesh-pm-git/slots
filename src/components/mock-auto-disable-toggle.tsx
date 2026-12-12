"use client";

import { useEffect, useState } from "react";

/**
 * Controller switch for the end-of-day disable: any candidate who still has no
 * mock recorded for the day is disabled just after midnight.
 */
export default function MockAutoDisableToggle() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mock/auto-disable", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { on: boolean }) => {
        if (!cancelled) setOn(data.on);
      })
      .catch(() => {
        if (!cancelled) setError("Could not read the setting.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle() {
    if (on === null) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/mock/auto-disable", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ on: !on }),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Could not change the setting.");
      return;
    }
    setOn(result.on);
  }

  if (on === null) return null;

  return (
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-3 pt-3 sm:px-4">
      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold tracking-wider text-slate-800 uppercase">
        Auto-disable
      </span>
      <p className="text-sm text-slate-700">
        {on
          ? "Candidates with no mock by end of day are disabled."
          : "End-of-day disable is off."}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
      >
        Turn {on ? "off" : "on"}
      </button>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
    </div>
  );
}
