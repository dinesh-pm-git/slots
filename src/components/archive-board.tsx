"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import CandidateHistory from "@/components/candidate-history";
import {
  SCHEDULE_LOCALE,
  SLOT_COUNT,
  fromDateKey,
  longDateLabel,
  sessionRangeLabel,
  shiftDateKey,
  slotStartLabel,
  slotStartMinutes,
} from "@/lib/time";
import type { Booking, Panel, ScheduleView } from "@/lib/types";
import { usePolledResource } from "@/lib/use-poll";

/** How far back the archive reaches, ending yesterday. */
export const ARCHIVE_DAYS = 30;

/** Rows always shown, so a quiet day still reads as a working day. */
const DEFAULT_FIRST_SLOT = 4; // 9:00 AM
const DEFAULT_LAST_SLOT = 21; // 5:30 PM block, ends 6:00 PM

const ROW_REM = 2.75;

type ArchiveData = ScheduleView & { closedPanelIds?: string[] };

const chipDate = (key: string) => {
  const date = fromDateKey(key);
  return {
    weekday: date.toLocaleDateString(SCHEDULE_LOCALE, { weekday: "short" }),
    day: date.getDate(),
    month: date.toLocaleDateString(SCHEDULE_LOCALE, { month: "short" }),
  };
};

/**
 * Read-only look back at the last 30 days of the schedule grid, for Reports.
 * It reads the same controller feed as the live Schedule page, so what it
 * shows is the bookings as they stand now (cancelled sessions are gone).
 */
export default function ArchiveBoard({ today }: { today: string }) {
  const lastDay = shiftDateKey(today, -1);
  const firstDay = shiftDateKey(today, -ARCHIVE_DAYS);
  const [dateKey, setDateKey] = useState(lastDay);
  const [historyId, setHistoryId] = useState<string | null>(null);

  // Past days rarely change, so poll slowly.
  const { data, error, loading } = usePolledResource<ArchiveData>(
    `/api/schedule?date=${dateKey}`,
    60_000,
  );

  const days = useMemo(() => {
    const list: string[] = [];
    for (let key = lastDay; key >= firstDay; key = shiftDateKey(key, -1)) {
      list.push(key);
    }
    return list;
  }, [firstDay, lastDay]);

  const bookings = useMemo(() => data?.bookings ?? [], [data]);

  // A panel retired since still shows on the days it ran.
  const panels = useMemo<Panel[]>(() => {
    const list = [...(data?.panels ?? [])];
    for (const booking of bookings) {
      if (!list.some((panel) => panel.id === booking.panelId)) {
        list.push({ id: booking.panelId, label: booking.panelId });
      }
    }
    return list;
  }, [data, bookings]);

  const closed = useMemo(
    () => new Set(data?.closedPanelIds ?? []),
    [data],
  );

  const [firstSlot, lastSlot] = useMemo(() => {
    let first = DEFAULT_FIRST_SLOT;
    let last = DEFAULT_LAST_SLOT;
    for (const booking of bookings) {
      first = Math.min(first, booking.slotIndex);
      last = Math.max(last, booking.slotIndex + booking.slotCount - 1);
    }
    return [Math.max(0, first), Math.min(SLOT_COUNT - 1, last)];
  }, [bookings]);

  const rows = lastSlot - firstSlot + 1;
  const totalMinutes = bookings.reduce(
    (sum, booking) => sum + booking.slotCount * 30,
    0,
  );
  const noMock = bookings.filter((booking) => booking.needsMock).length;

  const step = (offset: number) => {
    const next = shiftDateKey(dateKey, offset);
    if (next >= firstDay && next <= lastDay) setDateKey(next);
  };

  const stepButton =
    "flex min-h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-lg leading-none font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-35";

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/reports"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
          >
            &lsaquo; Reports
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Schedule archive
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            The schedule grid for each of the last {ARCHIVE_DAYS} days.
            Read only.
          </p>
        </div>
      </header>

      {/* Day picker: a scrolling strip, newest first, plus a step either way. */}
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Earlier day"
            disabled={dateKey <= firstDay}
            onClick={() => step(-1)}
            className={stepButton}
          >
            &lsaquo;
          </button>
          <div
            role="group"
            aria-label="Archive day"
            className="thin-scroll flex min-w-0 flex-1 flex-row-reverse gap-1 overflow-x-auto"
          >
            {days.map((key) => {
              const chip = chipDate(key);
              const selected = key === dateKey;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setDateKey(key)}
                  className={`flex w-14 shrink-0 flex-col items-center rounded-lg px-1 py-1.5 text-xs transition ${
                    selected
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span className="font-medium">{chip.weekday}</span>
                  <span className="text-base font-semibold leading-tight">
                    {chip.day}
                  </span>
                  <span>{chip.month}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Later day"
            disabled={dateKey >= lastDay}
            onClick={() => step(1)}
            className={stepButton}
          >
            &rsaquo;
          </button>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold text-slate-900">
          {longDateLabel(dateKey)}
        </h2>
        {data && data.date === dateKey ? (
          <p className="text-sm text-slate-600">
            {bookings.length} session{bookings.length === 1 ? "" : "s"}
            {bookings.length > 0
              ? ` · ${(totalMinutes / 60).toLocaleString(SCHEDULE_LOCALE)} h`
              : ""}
            {noMock > 0 ? (
              <span className="text-rose-700">
                {" "}
                · {noMock} without a mock
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : loading || !data ? (
        <p className="mt-6 text-sm text-slate-500">Loading schedule...</p>
      ) : (
        <div className="thin-scroll mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div
            className="grid min-w-max"
            style={{
              gridTemplateColumns: `4.5rem repeat(${panels.length}, minmax(9.5rem, 1fr))`,
            }}
          >
            {/* Header row */}
            <div className="sticky left-0 z-20 border-b border-slate-200 bg-slate-50" />
            {panels.map((panel) => (
              <div
                key={panel.id}
                className="border-b border-l border-slate-200 bg-slate-50 px-2 py-2 text-center text-sm font-semibold text-slate-800"
              >
                {panel.label}
                {closed.has(panel.id) ? (
                  <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                    Closed
                  </span>
                ) : null}
              </div>
            ))}

            {/* Body: a time column, then one column per panel with its
                sessions placed on a row grid of half-hour blocks. */}
            <div
              className="sticky left-0 z-10 grid bg-white"
              style={{ gridTemplateRows: `repeat(${rows}, ${ROW_REM}rem)` }}
            >
              {Array.from({ length: rows }, (_, i) => {
                const index = firstSlot + i;
                const onHour = slotStartMinutes(index) % 60 === 0;
                return (
                  <div
                    key={index}
                    className={`border-t px-2 pt-1 text-right text-[11px] tabular-nums ${
                      onHour
                        ? "border-slate-200 font-medium text-slate-600"
                        : "border-slate-100 text-slate-400"
                    }`}
                  >
                    {slotStartLabel(index)}
                  </div>
                );
              })}
            </div>

            {panels.map((panel) => (
              <PanelColumn
                key={panel.id}
                bookings={bookings.filter((b) => b.panelId === panel.id)}
                closed={closed.has(panel.id)}
                firstSlot={firstSlot}
                rows={rows}
                onOpenCandidate={setHistoryId}
              />
            ))}
          </div>
        </div>
      )}

      {historyId ? (
        <CandidateHistory
          candidateId={historyId}
          onClose={() => setHistoryId(null)}
        />
      ) : null}
    </div>
  );
}

function PanelColumn({
  bookings,
  closed,
  firstSlot,
  rows,
  onOpenCandidate,
}: {
  bookings: Booking[];
  closed: boolean;
  firstSlot: number;
  rows: number;
  onOpenCandidate: (id: string) => void;
}) {
  return (
    <div
      className={`relative grid border-l border-slate-200 ${closed ? "bg-slate-50" : ""}`}
      style={{ gridTemplateRows: `repeat(${rows}, ${ROW_REM}rem)` }}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className={`border-t ${
            slotStartMinutes(firstSlot + i) % 60 === 0
              ? "border-slate-200"
              : "border-slate-100"
          }`}
          style={{ gridRow: i + 1, gridColumn: 1 }}
        />
      ))}

      {bookings.map((booking) => (
        <button
          key={booking.id}
          type="button"
          onClick={() => onOpenCandidate(booking.candidateId)}
          title={`${booking.candidateName} · ${booking.companyName} · ${sessionRangeLabel(booking.slotIndex, booking.slotCount)}`}
          className={`z-[1] m-0.5 flex min-w-0 flex-col overflow-hidden rounded-lg border px-2 py-1 text-left text-xs transition hover:brightness-95 ${
            booking.sessionType === "Assessment"
              ? "border-amber-200 bg-amber-50"
              : "border-indigo-200 bg-indigo-50"
          }`}
          style={{
            gridColumn: 1,
            gridRow: `${booking.slotIndex - firstSlot + 1} / span ${booking.slotCount}`,
          }}
        >
          <span className="truncate font-semibold text-slate-900">
            {booking.candidateName}
          </span>
          <span className="truncate text-slate-600">{booking.companyName}</span>
          {booking.slotCount > 1 ? (
            <span className="truncate text-[11px] text-slate-500">
              {sessionRangeLabel(booking.slotIndex, booking.slotCount)} ·{" "}
              {booking.sessionType}
            </span>
          ) : null}
          {booking.needsMock ? (
            <span className="mt-auto w-fit rounded bg-rose-100 px-1 text-[10px] font-semibold text-rose-700">
              No mock
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
