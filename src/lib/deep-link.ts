import {
  DAY_START_MINUTES,
  SLOT_COUNT,
  SLOT_MINUTES,
  isValidDateKey,
} from "@/lib/time";

/**
 * Links into the Schedule page, for the Home Screen widget:
 *   /schedule?date=YYYY-MM-DD                             that day
 *   /schedule?date=YYYY-MM-DD&session=<id>                manage a session
 *   /schedule?date=YYYY-MM-DD&cell=CELL1&start=13:30&action=book
 *   /schedule?date=YYYY-MM-DD&action=lock                 the Maintenance lock
 * Nothing here acts on its own: a link only opens the screen, and the signed-in
 * controller does the rest.
 */
export type ScheduleLink = {
  date: string | null;
  session: string | null;
  cell: string | null;
  /** Start slot from start=HH:MM, or null when missing or off the grid. */
  slotIndex: number | null;
  /** The raw start= value, to name it in a notice when it is unusable. */
  start: string | null;
  action: "book" | "lock" | null;
};

type Params = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || null;

/** "13:30" -> its slot index, or null when it is not a block start. */
export function slotFromTime(value: string | null): number | null {
  const match = value?.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  const offset = minutes - DAY_START_MINUTES;
  if (offset < 0 || offset % SLOT_MINUTES !== 0) return null;
  const index = offset / SLOT_MINUTES;
  return index < SLOT_COUNT ? index : null;
}

export function parseScheduleLink(params: Params): ScheduleLink {
  const date = one(params.date);
  const action = one(params.action);
  const start = one(params.start);
  return {
    date: date && isValidDateKey(date) ? date : null,
    session: one(params.session),
    cell: one(params.cell)?.toUpperCase() ?? null,
    slotIndex: slotFromTime(start),
    start,
    action: action === "book" || action === "lock" ? action : null,
  };
}

/** The path and query to come back to after sign-in. */
export function returnPath(pathname: string, params: Params): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = one(value);
    if (first !== null) query.set(key, first);
  }
  const text = query.toString();
  return text ? `${pathname}?${text}` : pathname;
}

/**
 * Only a path on this site: "/schedule?..." passes, "//evil.com" and
 * "https://..." do not, so the sign-in page cannot be used as a redirector.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\")) return null;
  return value;
}
