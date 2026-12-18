import { fail, json, serverError } from "@/lib/http";
import { getScheduleView, listPanels } from "@/lib/queries";
import { listClosures } from "@/lib/waiting";
import { HELD_LABEL, HELD_SLOT_INDEXES, isHoldLocked } from "@/lib/hold";
import {
  SLOT_MINUTES,
  isValidDateKey,
  sessionEndLabel,
  slotStartLabel,
  slotStartMinutes,
} from "@/lib/time";

/**
 * Read-only schedule for one day, with no sign-in, for a phone Home Screen
 * widget. GET only: nothing here writes. It deliberately shows full candidate
 * names and companies - the owner chose that, knowing the link is public.
 * Recruiter contacts, candidate ids and mock status are left out.
 */

const TIMEZONE = "Asia/Kolkata";

function todayInKolkata(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export async function GET(request: Request) {
  try {
    const requested = new URL(request.url).searchParams.get("date");
    const date = requested ?? todayInKolkata();
    if (!isValidDateKey(date)) return fail("Use ?date=YYYY-MM-DD.", 400);

    const [panels, bookings, closedPanelIds, holdLocked] = await Promise.all([
      listPanels(),
      getScheduleView(date),
      listClosures(date),
      isHoldLocked(date),
    ]);

    const closed = new Set(closedPanelIds);
    const sessions = bookings
      .slice()
      .sort(
        (a, b) =>
          a.slotIndex - b.slotIndex || a.panelId.localeCompare(b.panelId),
      )
      .map((booking) => {
        const start = slotStartMinutes(booking.slotIndex);
        const end = start + booking.slotCount * SLOT_MINUTES;
        return {
          // The booking's random UUID: opaque, for the widget's manage link
          // /schedule?date=...&session=<id>.
          id: booking.id,
          cell: booking.panelId,
          start: hhmm(start),
          end: hhmm(end),
          startLabel: slotStartLabel(booking.slotIndex),
          endLabel: sessionEndLabel(booking.slotIndex, booking.slotCount),
          candidateName: booking.candidateName,
          company: booking.companyName,
          sessionType: booking.sessionType,
        };
      });

    const cells = panels.map((panel) => ({
      name: panel.label,
      handler: null as string | null, // not stored yet
      closed: closed.has(panel.id),
      bookedCount: bookings.filter((b) => b.panelId === panel.id).length,
    }));

    const heldStart = slotStartMinutes(HELD_SLOT_INDEXES[0]);
    const maintenance = holdLocked
      ? {
          start: hhmm(heldStart),
          end: hhmm(heldStart + HELD_SLOT_INDEXES.length * SLOT_MINUTES),
          label: HELD_LABEL,
          note: "Held for candidates on every cell; controllers can still book it.",
        }
      : null;

    return json({
      date,
      timezone: TIMEZONE,
      total: sessions.length,
      cells,
      sessions,
      maintenance,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    return serverError(error);
  }
}
