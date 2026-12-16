import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Table } from "./rules";

// Local tests and manual QA only. Always create a new in-memory cluster,
// ignoring any inherited PostgreSQL settings. PGlite has a single connection.
export async function isolated(loadDataDir?: Blob) {
  const pg = new PGlite({ loadDataDir });
  await pg.exec(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );
  let available = Promise.resolve();
  return {
    async connect() {
      const prev = available;
      let release!: () => void;
      available = new Promise((resolve) => {
        release = resolve;
      });
      await prev;
      return {
        release,
        async query(sql: string, values?: unknown[]) {
          const result = await pg.query<Record<string, unknown>>(sql, values);
          return { rows: result.rows, rowCount: result.rows.length };
        },
      };
    },
    exec: (sql: string) => pg.exec(sql),
    async read(id: string): Promise<Table> {
      const { rows } = await pg.query<{ data: string }>(
        "SELECT data FROM vo_games WHERE id=$1",
        [id],
      );
      return JSON.parse(rows[0].data);
    },
    async replace(id: string, table: Table) {
      await pg.query(
        "UPDATE vo_games SET data=$2,revision=$3,event_cursor=$4,wake_at=0 WHERE id=$1",
        [
          id,
          JSON.stringify(table),
          table.revision,
          table.events?.at(-1)?.seq ?? 0,
        ],
      );
    },
    snapshot: () => pg.dumpDataDir(),
    close: () => pg.close(),
  };
}
