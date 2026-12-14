import { sessionRangeLabel } from "@/lib/time";

/**
 * The hour the Maintenance hold covers. Kept apart from hold.ts, which reads
 * the database, so client components can import it too.
 */
export const HELD_SLOT_INDEX = 13; // 13:30 - slot 0 is 07:00, 30 minutes each.

/** One hour: the 13:30 and 14:00 blocks. */
export const HELD_SLOT_INDEXES = [13, 14];

export const HELD_LABEL = sessionRangeLabel(
  HELD_SLOT_INDEX,
  HELD_SLOT_INDEXES.length,
);
