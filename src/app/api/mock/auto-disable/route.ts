import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { fail, forbidden, json, readJson, serverError, unauthorized } from "@/lib/http";
import { AUTO_DISABLE_NO_MOCK_KEY, getFlag, setFlag } from "@/lib/settings";
import { getSession, isController } from "@/lib/session";

/** Whether the end-of-day no-mock disable is on. Controller only. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    if (!isController(session)) return forbidden();

    return json({ on: await getFlag(AUTO_DISABLE_NO_MOCK_KEY, true) });
  } catch (error) {
    return serverError(error);
  }
}

/** Turn the end-of-day no-mock disable on or off. Controller only. */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return unauthorized();
    if (!isController(session)) return forbidden();

    const body = await readJson(request);
    if (typeof body.on !== "boolean") return fail("Say on or off.", 400);

    await setFlag(AUTO_DISABLE_NO_MOCK_KEY, body.on, session.controllerId);

    await recordAudit({
      session,
      action: AUDIT_ACTIONS.mockAutoDisableChanged,
      summary: `${session.name} turned ${body.on ? "on" : "off"} the end-of-day disable for candidates with no mock.`,
      subjectLabel: "No-mock auto-disable",
      details: { on: body.on },
    });

    return json({ on: body.on });
  } catch (error) {
    return serverError(error);
  }
}
