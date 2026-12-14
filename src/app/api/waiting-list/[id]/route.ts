import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { sql } from "@/lib/db";
import { fail, forbidden, json, serverError, unauthorized } from "@/lib/http";
import { placeWaitingEntry } from "@/lib/seat-waiting";
import { getSession } from "@/lib/session";
import { sessionRangeLabel } from "@/lib/time";
import { findWaitingEntry, leaveWaitingList } from "@/lib/waiting";

type Params = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Give a waiting entry a seat.
 *
 * Controller only, and only onto a panel that is genuinely free (see
 * placeWaitingEntry).
 */
export async function POST(_request: Request, { params }: Params) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    if (session.role !== "controller") return forbidden();

    const { id } = await params;
    if (!UUID.test(id)) return fail("Unknown waiting entry.", 404);

    const result = await placeWaitingEntry(id, session);
    if (result.ok) {
      return json({ bookingId: result.bookingId, panelId: result.panelId }, 201);
    }
    switch (result.reason) {
      case "gone":
        return fail("Unknown waiting entry.", 404);
      case "no_panel":
        return fail("No panel is free at that time yet.", 409);
      case "candidate_busy":
        return fail("They already have a session at that time.", 409);
      default:
        return fail("That time was taken while placing them.", 409);
    }
  } catch (error) {
    return serverError(error);
  }
}

/** Leave the queue. Candidates may only remove their own entry. */
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();

    const { id } = await params;
    if (!UUID.test(id)) return fail("Unknown waiting entry.", 404);

    const entry = await findWaitingEntry(id);
    if (!entry) return fail("Unknown waiting entry.", 404);

    const removed = await leaveWaitingList(
      id,
      session.role === "candidate" ? session.candidateId : null,
    );
    if (!removed) return forbidden();

    const [who] = await sql<{ name: string }[]>`
      select name from candidates where id = ${entry.candidateId}
    `;

    await recordAudit({
      session,
      action: AUDIT_ACTIONS.waitingLeft,
      summary:
        `${session.name} removed ${who?.name ?? "a candidate"} from the ` +
        `waiting list for ${entry.slotDate} ` +
        `${sessionRangeLabel(entry.slotIndex, entry.slotCount)}.`,
      subjectLabel: who?.name ?? null,
      details: { waitingId: id },
    });

    return json({ id, removed: true });
  } catch (error) {
    return serverError(error);
  }
}
