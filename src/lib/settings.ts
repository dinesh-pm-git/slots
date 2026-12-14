import { sql } from "@/lib/db";

/**
 * Small settings the controllers can change, stored in app_settings as JSON
 * objects. A key with no row keeps the default the caller passes in.
 *
 * Values are written with sql.json() so they are stored as a JSON object.
 * Passing JSON.stringify(...) with a ::jsonb cast double-encodes it into a
 * JSON *string*, which reads back without its fields - that bug shipped once,
 * so readSetting() also unwraps a string value for rows written that way.
 */
export async function readSetting(key: string): Promise<Record<string, unknown> | null> {
  const rows = await sql<{ value: unknown }[]>`
    select value from app_settings where key = ${key} limit 1
  `;
  let value = rows[0]?.value;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export async function writeSetting(
  key: string,
  value: Record<string, string | number | boolean | null>,
  updatedBy: string | null,
): Promise<void> {
  await sql`
    insert into app_settings (key, value, updated_by)
    values (${key}, ${sql.json(value)}, ${updatedBy})
    on conflict (key) do update
       set value = excluded.value,
           updated_by = excluded.updated_by,
           updated_at = now()
  `;
}

export async function getFlag(key: string, defaultValue: boolean): Promise<boolean> {
  const stored = (await readSetting(key))?.on;
  return typeof stored === "boolean" ? stored : defaultValue;
}

export async function setFlag(key: string, on: boolean, controllerId: string): Promise<void> {
  await writeSetting(key, { on }, controllerId);
}

export const AUTO_DISABLE_NO_MOCK_KEY = "auto_disable_no_mock";
