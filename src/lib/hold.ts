import { sql } from "@/lib/db";
import { coveredSlots } from "@/lib/time";

/**
 * The candidate Maintenance hold.
 *
 * While locked, candidates see the 1:30 PM block as "Fully booked" with the
 * waiting list on offer, the same as any time whose panels are all taken.
 * Controllers are not affected and can still book it. A controller unlocks it
 * from the Schedule page.
 *
 * The block and the default state are hardcoded here. Only the locked/unlocked
 * value is stored, in app_settings, so it survives reloads and is shared by
 * every browser.
 */
export const HELD_SLOT_INDEX = 13; // 13:30 - slot 0 is 07:00, 30 minutes each.

const SETTING_KEY = "candidate_hold_1330";
const DEFAULT_LOCKED = true;

export async function isHoldLocked(): Promise<boolean> {
  const rows = await sql<{ value: { locked?: unknown } }[]>`
    select value from app_settings where key = ${SETTING_KEY} limit 1
  `;
  const stored = rows[0]?.value?.locked;
  return typeof stored === "boolean" ? stored : DEFAULT_LOCKED;
}

export async function setHoldLocked(
  locked: boolean,
  controllerId: string,
): Promise<void> {
  await sql`
    insert into app_settings (key, value, updated_by)
    values (${SETTING_KEY}, ${JSON.stringify({ locked })}::jsonb, ${controllerId})
    on conflict (key) do update
       set value = excluded.value,
           updated_by = excluded.updated_by,
           updated_at = now()
  `;
}

/** Whether a session starting at `slotIndex` for `slotCount` blocks covers the hold. */
export function coversHold(slotIndex: number, slotCount: number): boolean {
  return coveredSlots(slotIndex, slotCount).includes(HELD_SLOT_INDEX);
}
