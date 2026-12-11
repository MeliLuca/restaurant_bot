// POST /api/ui-test — one line per sent round of the mobile A/B/C UI test
// (docs/superpowers/specs/2026-12-11-mobile-ui-ab-design.md). Appended to a
// JSON-lines file under .rms/ (gitignored), one file per environment, so the
// test needs no table and no migration on the production database.

import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { isUiTestRecord } from "@/lib/ui-test/record";

export const dynamic = "force-dynamic";

function logFile(): string {
  // RMS_DIST_DIR is set only by `./rms prod`
  const env = process.env.RMS_DIST_DIR ? "prod" : "dev";
  return path.join(process.cwd(), ".rms", `ui-ab-${env}.jsonl`);
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isUiTestRecord(body)) {
    return NextResponse.json({ error: "Invalid record" }, { status: 400 });
  }
  const file = logFile();
  await mkdir(path.dirname(file), { recursive: true });
  await appendFile(file, JSON.stringify(body) + "\n", "utf8");
  return NextResponse.json({ ok: true });
}
