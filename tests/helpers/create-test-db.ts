import { Kysely } from "kysely";
import { PGlite } from "@electric-sql/pglite";
import { PGliteDialect } from "kysely-pglite-dialect";
import type { IRelationalDb } from "@powerhousedao/shared/processors";
import type { DB } from "../../processors/graph-indexer/schema.js";
import { up, down } from "../../processors/graph-indexer/migrations.js";

/**
 * The data directory of a database the migrations have run on. It is the same
 * for every test, so it is built once per test file and each test restores a
 * copy: every test still gets a database of its own, without starting PGlite
 * from nothing and migrating again.
 */
let migrated: Promise<Blob> | undefined;

async function migratedDataDir(): Promise<Blob> {
  const pglite = new PGlite();
  const db = new Kysely<DB>({ dialect: new PGliteDialect(pglite) });
  await up(db as unknown as IRelationalDb<DB>);
  const dataDir = await pglite.dumpDataDir("none");
  await pglite.close();
  return dataDir;
}

export async function createTestDb() {
  const pglite = new PGlite({ loadDataDir: await (migrated ??= migratedDataDir()) });
  const db = new Kysely<DB>({ dialect: new PGliteDialect(pglite) });
  return {
    db,
    pglite,
    cleanup: async () => {
      await down(db as unknown as IRelationalDb<DB>);
      // The dialect's destroy only drops its reference; without the close the
      // instance stays in memory until the test file ends.
      await db.destroy();
      await pglite.close();
    },
  };
}
