// Apply apps/tavola/db/migrations/*.sql in name order, once each.
// Usage: TAVOLA_DATABASE_URL=… node db/migrate.cjs   (npm run db:migrate)
const fs = require("node:fs");
const path = require("node:path");
const postgres = require("postgres");

async function main() {
  const url = process.env.TAVOLA_DATABASE_URL;
  if (!url) throw new Error("TAVOLA_DATABASE_URL is not set");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`create table if not exists schema_migrations (
      name text primary key, applied_at timestamptz not null default now())`;
    const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
    const dir = path.join(__dirname, "migrations");
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(file)) continue;
      const body = fs.readFileSync(path.join(dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into schema_migrations (name) values (${file}) on conflict do nothing`;
      });
      console.log(`applied ${file}`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
