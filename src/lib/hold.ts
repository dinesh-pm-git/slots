import { readSetting, writeSetting } from "@/lib/settings";
import { coveredSlots, sessionRangeLabel } from "@/lib/time";

/**
 * The candidate Maintenance hold.
 *
 * While locked, candidates see 1:30-2:30 PM as "Fully booked" with the
 * waiting list on offer, the same as any time whose panels are all taken.
 * Controllers are not affected and can still book it. A controller unlocks it
 * from the Schedule page.
 *
 * The block and the default state are hardcoded here. Only the locked/unlocked
 * value is stored, in app_settings, so it survives reloads and is shared by
 * every browser.
 */
export const HELD_SLOT_INDEX = 13; // 13:30 - slot 0 is 07:00, 30 minutes each.
/** One hour: the 13:30 and 14:00 blocks. */
export const HELD_SLOT_INDEXES = [13, 14];
export const HELD_LABEL = sessionRangeLabel(HELD_SLOT_INDEX, HELD_SLOT_INDEXES.length);

const SETTING_KEY = "candidate_hold_1330";
const DEFAULT_LOCKED = true;

export async function isHoldLocked(): Promise<boolean> {
  const stored = (await readSetting(SETTING_KEY))?.locked;
  return typeof stored === "boolean" ? stored : DEFAULT_LOCKED;
}

export async function setHoldLocked(
  locked: boolean,
  controllerId: string,
): Promise<void> {
  await writeSetting(SETTING_KEY, { locked }, controllerId);
}

/** Whether a session starting at `slotIndex` for `slotCount` blocks covers the hold. */
export function coversHold(slotIndex: number, slotCount: number): boolean {
  return coveredSlots(slotIndex, slotCount).some((index) =>
    HELD_SLOT_INDEXES.includes(index),
  );
}
