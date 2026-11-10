import postgres from "postgres";
import { env } from "./env";

// One pool per process (kept on globalThis so `next dev` reloads don't leak
// connections). Server-only: nothing under client/ or components/ imports it.

export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;
/** Either the pool or an open transaction */
export type Db = Sql | Tx;

const g = globalThis as unknown as { __tavolaSql?: Sql; __tavolaSqlUrl?: string };

export function db(): Sql {
  const url = env.databaseUrl();
  if (!g.__tavolaSql || g.__tavolaSqlUrl !== url) {
    g.__tavolaSql = postgres(url, {
      max: Number(process.env.TAVOLA_DB_POOL || 10),
      onnotice: () => {},
      idle_timeout: 30,
    });
    g.__tavolaSqlUrl = url;
  }
  return g.__tavolaSql;
}

/** Close the pool (tests, scripts). */
export async function closeDb(): Promise<void> {
  const s = g.__tavolaSql;
  g.__tavolaSql = undefined;
  g.__tavolaSqlUrl = undefined;
  if (s) await s.end({ timeout: 5 });
}

/** uuid[] parameter */
export function uuids(sql: Db, ids: readonly string[]) {
  return sql.array([...ids], 2950 /* uuid */);
}
