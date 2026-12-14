import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { fail, forbidden, json, readJson, serverError, unauthorized } from "@/lib/http";
import {
  HELD_LABEL,
  HELD_SLOT_INDEXES,
  isHoldLocked,
  setHoldLocked,
} from "@/lib/hold";
import { seatWaitingOnHold } from "@/lib/seat-waiting";
import { getSession, isController } from "@/lib/session";
import { isDateInWindow, isValidDateKey, longDateLabel } from "@/lib/time";

/**
 * Whether the candidate Maintenance hold is on for a date (`?date=`). Every
 * day is locked unless a controller unlocked it. Any signed-in user may read it.
 */
export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const date = new URL(request.url).searchParams.get("date") ?? "";
    if (!isValidDateKey(date)) return fail("Invalid or missing date.", 400);

    return json({
      date,
      locked: await isHoldLocked(date),
      slotIndexes: HELD_SLOT_INDEXES,
      label: HELD_LABEL,
    });
  } catch (error) {
    return serverError(error);
  }
}

/** Lock or unlock the hold for one date. Controllers only. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    if (!isController(session)) return forbidden();

    const body = await readJson(request);
    if (typeof body.locked !== "boolean") return fail("Say locked or unlocked.", 400);
    const date = typeof body.date === "string" ? body.date : "";
    if (!isValidDateKey(date) || !isDateInWindow(date)) {
      return fail("Pick a date within the booking window.", 400);
    }

    await setHoldLocked(date, body.locked, session.controllerId);

    const label = HELD_LABEL;
    const day = longDateLabel(date);
    await recordAudit({
      session,
      action: AUDIT_ACTIONS.holdChanged,
      summary: `${session.name} ${body.locked ? "locked" : "unlocked"} the ${label} Maintenance hold for candidates on ${day}.`,
      subjectLabel: `Maintenance ${label}, ${date}`,
      details: { date, locked: body.locked, slotIndexes: HELD_SLOT_INDEXES },
    });

    // Unlocking frees the hour, so seat whoever was queued for it that day.
    const seated = body.locked ? null : await seatWaitingOnHold(date, session);

    return json({
      date,
      locked: body.locked,
      slotIndexes: HELD_SLOT_INDEXES,
      label,
      seated,
    });
  } catch (error) {
    return serverError(error);
  }
}
