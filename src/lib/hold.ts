import { readSetting, writeSetting } from "@/lib/settings";
import { HELD_SLOT_INDEXES } from "@/lib/hold-hours";
import { coveredSlots } from "@/lib/time";

export { HELD_LABEL, HELD_SLOT_INDEX, HELD_SLOT_INDEXES } from "@/lib/hold-hours";

/**
 * The candidate Maintenance hold.
 *
 * While locked, candidates see 1:30-2:30 PM as "Fully booked" with the
 * waiting list on offer, the same as any time whose panels are all taken.
 * Controllers are not affected and can still book it. A controller unlocks it
 * from the Schedule page.
 *
 * The hour and the default state are hardcoded here. The hold is per date:
 * every day is locked unless a controller unlocks that day, and only those
 * changes are stored, in app_settings, one row per date.
 */

/** One app_settings row per date that has been changed from the default. */
const settingKey = (date: string) => `candidate_hold_1330:${date}`;

/** Every day starts locked; a controller unlocks one day at a time. */
const DEFAULT_LOCKED = true;

export async function isHoldLocked(date: string): Promise<boolean> {
  const stored = (await readSetting(settingKey(date)))?.locked;
  return typeof stored === "boolean" ? stored : DEFAULT_LOCKED;
}

export async function setHoldLocked(
  date: string,
  locked: boolean,
  controllerId: string,
): Promise<void> {
  await writeSetting(settingKey(date), { locked }, controllerId);
}

/** Whether a session starting at `slotIndex` for `slotCount` blocks covers the hold. */
export function coversHold(slotIndex: number, slotCount: number): boolean {
  return coveredSlots(slotIndex, slotCount).some((index) =>
    HELD_SLOT_INDEXES.includes(index),
  );
}
