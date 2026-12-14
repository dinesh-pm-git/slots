import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { fail, forbidden, json, readJson, serverError, unauthorized } from "@/lib/http";
import {
  HELD_LABEL,
  HELD_SLOT_INDEXES,
  isHoldLocked,
  setHoldLocked,
} from "@/lib/hold";
import { getSession, isController } from "@/lib/session";

/** Whether the candidate Maintenance hold is on. Any signed-in user may read it. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    return json({
      locked: await isHoldLocked(),
      slotIndexes: HELD_SLOT_INDEXES,
      label: HELD_LABEL,
    });
  } catch (error) {
    return serverError(error);
  }
}

/** Lock or unlock the hold. Controllers only. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    if (!isController(session)) return forbidden();

    const body = await readJson(request);
    if (typeof body.locked !== "boolean") return fail("Say locked or unlocked.", 400);

    await setHoldLocked(body.locked, session.controllerId);

    const label = HELD_LABEL;
    await recordAudit({
      session,
      action: AUDIT_ACTIONS.holdChanged,
      summary: `${session.name} ${body.locked ? "locked" : "unlocked"} the ${label} Maintenance hold for candidates.`,
      subjectLabel: `Maintenance ${label}`,
      details: { locked: body.locked, slotIndexes: HELD_SLOT_INDEXES },
    });

    return json({ locked: body.locked, slotIndexes: HELD_SLOT_INDEXES, label });
  } catch (error) {
    return serverError(error);
  }
}
