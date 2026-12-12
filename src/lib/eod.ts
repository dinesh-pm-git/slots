import { AUDIT_ACTIONS, recordAudit } from "@/lib/audit";
import { disableUnmockedCandidates } from "@/lib/mock";
import { AUTO_DISABLE_NO_MOCK_KEY, getFlag, setFlag } from "@/lib/settings";
import { shiftDateKey, todayKey } from "@/lib/time";
import { sql } from "@/lib/db";

const LAST_SWEPT_KEY = "no_mock_last_swept";
/** Never sweep more than this many days in one go, however long the app sat unused. */
const MAX_CATCH_UP_DAYS = 14;

/**
 * End-of-day no-mock sweep, run on demand instead of by a scheduler.
 *
 * Called on candidate sign-in and when a controller opens the Mock page. It
 * sweeps every day since the last sweep up to yesterday, so nothing waits on
 * anyone remembering to open the app at midnight. A stored "last swept" date
 * makes repeat calls within a day do nothing.
 */
export async function runNoMockSweepIfDue(): Promise<void> {
  if (!(await getFlag(AUTO_DISABLE_NO_MOCK_KEY, true))) return;

  const yesterday = shiftDateKey(todayKey(), -1);
  const rows = await sql<{ value: { date?: unknown } }[]>`
    select value from app_settings where key = ${LAST_SWEPT_KEY} limit 1
  `;
  const last = typeof rows[0]?.value?.date === "string" ? rows[0].value.date : null;
  if (last === yesterday) return;

  // First run ever: only yesterday. Going further back would disable everyone
  // with an unmocked session in the past, which was never the intent.
  const earliest = shiftDateKey(yesterday, -(MAX_CATCH_UP_DAYS - 1));
  const from = last ? (last > earliest ? shiftDateKey(last, 1) : earliest) : yesterday;

  for (let date = from; date <= yesterday; date = shiftDateKey(date, 1)) {
    const disabled = await disableUnmockedCandidates(date);
    for (const candidate of disabled) {
      await recordAudit({
        session: null,
        action: AUDIT_ACTIONS.candidateDisabled,
        summary: `Auto-disabled ${candidate.name} (${candidate.token}): no mock recorded for ${date} by end of day.`,
        subjectLabel: `${candidate.name} (${candidate.token}) on ${date}`,
        details: { candidateId: candidate.id, date, reason: "no_mock_eod" },
      });
    }
  }

  await sql`
    insert into app_settings (key, value)
    values (${LAST_SWEPT_KEY}, ${JSON.stringify({ date: yesterday })}::jsonb)
    on conflict (key) do update set value = excluded.value, updated_at = now()
  `;
}
