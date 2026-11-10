import { db, type Db } from "./db";
import { ApiError } from "./http";

// Fixed one-minute windows in the rate_limits table, so the limit holds across
// server instances. Keys: "ip:<ip>:join", "ip:<ip>:write".

export const LIMITS = {
  /** joins per IP per minute (a whole table scanning at once fits easily) */
  join: 30,
  /** cart/round/payment writes per IP per minute (one restaurant Wi-Fi = one IP) */
  write: 600,
} as const;

export async function hit(key: string, limit: number, sql: Db = db()): Promise<void> {
  const [row] = await sql<{ hits: number }[]>`
    insert into rate_limits (key, window_start, hits)
    values (${key}, date_trunc('minute', now()), 1)
    on conflict (key, window_start) do update set hits = rate_limits.hits + 1
    returning hits`;
  if (row && row.hits > limit) {
    throw new ApiError("rate_limited", "Troppe richieste, riprova tra poco", { "retry-after": "60" });
  }
}

export async function pruneRateLimits(sql: Db = db()): Promise<void> {
  await sql`delete from rate_limits where window_start < now() - interval '10 minutes'`;
}
