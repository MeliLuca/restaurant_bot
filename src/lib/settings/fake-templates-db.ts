// Test helper: the few PostgREST calls the template saves make, on rows in
// memory. `beforeUpdate` runs between the read and the write, where another
// device would slip in.

type Row = Record<string, unknown>;

export function fakeTemplatesDb(rows: Row[], beforeUpdate?: (rows: Row[]) => void) {
  const updates: { fields: Row; filters: [string, unknown][] }[] = [];

  function query(fields: Row | null) {
    const filters: [string, unknown][] = [];
    const run = () => {
      if (fields) {
        beforeUpdate?.(rows);
        updates.push({ fields, filters });
      }
      const hit = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (fields) {
        const clash = rows.some((r) => !hit.includes(r) && r.name === fields.name);
        if (hit.length > 0 && clash) return { data: null, error: { code: "23505", message: "dup" } };
        hit.forEach((r) => Object.assign(r, fields));
      }
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return q;
      },
      maybeSingle: async () => {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      },
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return q;
  }

  return {
    rows,
    updates,
    client: {
      from: () => ({ select: () => query(null), update: (fields: Row) => query(fields) }),
    },
  };
}
