import { sql } from "@/lib/db";

/**
 * Small on/off settings the controllers can change, stored in app_settings.
 * A key with no row keeps the default the caller passes in.
 */
export async function getFlag(key: string, defaultValue: boolean): Promise<boolean> {
  const rows = await sql<{ value: { on?: unknown } }[]>`
    select value from app_settings where key = ${key} limit 1
  `;
  const stored = rows[0]?.value?.on;
  return typeof stored === "boolean" ? stored : defaultValue;
}

export async function setFlag(
  key: string,
  on: boolean,
  controllerId: string,
): Promise<void> {
  await sql`
    insert into app_settings (key, value, updated_by)
    values (${key}, ${JSON.stringify({ on })}::jsonb, ${controllerId})
    on conflict (key) do update
       set value = excluded.value,
           updated_by = excluded.updated_by,
           updated_at = now()
  `;
}

export const AUTO_DISABLE_NO_MOCK_KEY = "auto_disable_no_mock";
