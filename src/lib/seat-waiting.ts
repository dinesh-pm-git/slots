import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { conflictConstraint, sql } from "@/lib/db";
import { HELD_SLOT_INDEXES } from "@/lib/hold";
import { listFreePanels } from "@/lib/queries";
import type { Session } from "@/lib/session";
import { coveredSlots, isSlotInPast, sessionRangeLabel } from "@/lib/time";
import { findWaitingEntry, markWaitingPlaced } from "@/lib/waiting";

export type PlaceResult =
  | { ok: true; bookingId: string; panelId: string; candidateName: string }
  | { ok: false; reason: "gone" | "no_panel" | "taken" | "candidate_busy" };

/**
 * Seats one waiting entry on the lowest free panel and records it.
 *
 * Only onto a panel that is genuinely free. The insert is still guarded by the
 * overlap constraints, so losing a race fails rather than double-booking.
 * `session` is the controller who placed them, or null when the system did.
 */
export async function placeWaitingEntry(
  id: string,
  session: Session | null,
): Promise<PlaceResult> {
  const entry = await findWaitingEntry(id);
  if (!entry) return { ok: false, reason: "gone" };

  const free = await listFreePanels(
    entry.slotDate,
    entry.slotIndex,
    entry.slotCount,
  );
  if (free.length === 0) return { ok: false, reason: "no_panel" };
  const panel = free[0];

  let bookingId: string;
  try {
    const inserted = await sql<{ id: string }[]>`
      insert into bookings
        (panel_id, candidate_id, slot_date, slot_index, slot_count,
         company_name, session_type, recruiter_phone, recruiter_email,
         booked_by)
      values
        (${panel.id}, ${entry.candidateId}, ${entry.slotDate}::date,
         ${entry.slotIndex}, ${entry.slotCount}, ${entry.companyName},
         ${entry.sessionType}, ${entry.recruiterPhone},
         ${entry.recruiterEmail}, 'controller')
      returning id
    `;
    bookingId = inserted[0].id;
  } catch (error) {
    const constraint = conflictConstraint(error);
    if (constraint === "bookings_no_candidate_overlap") {
      return { ok: false, reason: "candidate_busy" };
    }
    if (constraint) return { ok: false, reason: "taken" };
    throw error;
  }

  await markWaitingPlaced(id, bookingId);

  const [who] = await sql<{ name: string }[]>`
    select name from candidates where id = ${entry.candidateId}
  `;
  const candidateName = who?.name ?? "a candidate";

  await recordAudit({
    session,
    action: AUDIT_ACTIONS.waitingPlaced,
    summary:
      `${session?.name ?? "System"} placed ${candidateName} from the ` +
      `waiting list onto ${panel.id}, ${entry.slotDate} ` +
      `${sessionRangeLabel(entry.slotIndex, entry.slotCount)}` +
      (session ? "." : " after the Maintenance hold was unlocked."),
    subjectLabel: who?.name ?? null,
    details: { waitingId: id, bookingId, panelId: panel.id },
  });

  return { ok: true, bookingId, panelId: panel.id, candidateName };
}

export type SeatOutcome = {
  placed: { candidateName: string; panelId: string; date: string; slotIndex: number }[];
  /** Still waiting: no panel free, or they already have a session then. */
  leftWaiting: number;
};

/**
 * After the Maintenance hold is unlocked for a date, seats everyone queued on
 * the held hour that day, first come first served.
 *
 * Sessions whose first half hour is already over are left alone. Anyone who cannot be
 * seated (all panels taken, or already booked at that time) stays in the queue.
 */
export async function seatWaitingOnHold(
  date: string,
  session: Session | null,
): Promise<SeatOutcome> {
  const outcome: SeatOutcome = { placed: [], leftWaiting: 0 };
  const now = new Date();

  const queued = await sql<
    { id: string; slot_date: string; slot_index: number; slot_count: number }[]
  >`
    select id,
           to_char(slot_date, 'YYYY-MM-DD') as slot_date,
           slot_index,
           slot_count
      from waiting_list
     where status = 'waiting'
       and slot_date = ${date}::date
     order by created_at, id
  `;

  for (const row of queued) {
    const slotIndex = Number(row.slot_index);
    const slotCount = Number(row.slot_count);
    const touchesHold = coveredSlots(slotIndex, slotCount).some((index) =>
      HELD_SLOT_INDEXES.includes(index),
    );
    if (!touchesHold) continue;
    if (isSlotInPast(row.slot_date, slotIndex, now)) continue;

    const result = await placeWaitingEntry(row.id, session);
    if (result.ok) {
      outcome.placed.push({
        candidateName: result.candidateName,
        panelId: result.panelId,
        date: row.slot_date,
        slotIndex,
      });
    } else if (result.reason !== "gone") {
      outcome.leftWaiting += 1;
    }
  }

  return outcome;
}
