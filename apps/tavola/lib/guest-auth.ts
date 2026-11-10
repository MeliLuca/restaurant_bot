import { identityFromRequest } from "./cookie";
import { db, type Db } from "./db";
import { ApiError } from "./http";

export interface SessionRow {
  id: string;
  qr_token: string;
  table_id: string;
  table_label: string;
  order_id: string;
  covers: number | null;
  status: "active" | "closed";
  opened_at: Date;
  closed_at: Date | null;
}

export interface Guest {
  session: SessionRow;
  device: { id: string; label: string };
}

/**
 * The guest behind the signed cookie. A missing/forged cookie, or one whose
 * device does not belong to that session, is `unauthorized` (rejoin from the
 * QR). A closed session is `session_closed` unless `allowClosed`.
 */
export async function loadGuest(
  req: Request,
  opts: { allowClosed?: boolean; sql?: Db } = {},
): Promise<Guest> {
  const id = identityFromRequest(req);
  if (!id) throw new ApiError("unauthorized", "Scansiona di nuovo il QR del tavolo");
  const sql = opts.sql ?? db();
  const [row] = await sql<(SessionRow & { device_label: string })[]>`
    select s.*, d.label as device_label
    from devices d join table_sessions s on s.id = d.session_id
    where d.id = ${id.deviceId} and s.id = ${id.sessionId}`;
  if (!row) throw new ApiError("unauthorized", "Scansiona di nuovo il QR del tavolo");
  const { device_label, ...session } = row;
  if (session.status !== "active" && !opts.allowClosed) {
    throw new ApiError("session_closed", "Tavolo chiuso, chiedi al personale");
  }
  return { session, device: { id: id.deviceId, label: device_label } };
}

/** Re-read the session under a row lock inside a transaction; serialises
 * writers of one table (rounds, payments, joins). */
export async function lockActiveSession(tx: Db, sessionId: string): Promise<SessionRow> {
  const [s] = await tx<SessionRow[]>`select * from table_sessions where id = ${sessionId} for update`;
  if (!s) throw new ApiError("unauthorized", "Scansiona di nuovo il QR del tavolo");
  if (s.status !== "active") throw new ApiError("session_closed", "Tavolo chiuso, chiedi al personale");
  return s;
}
