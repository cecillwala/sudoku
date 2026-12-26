import { Kysely, PGliteDialect, PostgresDialect, sql, type Generated } from 'kysely';
import { Pool } from 'pg';

/** One player's result on one level. The first finish is the one that counts, so there is never a second row. */
type ScoreRow = {
  user_id: string; level: number; points: number; seconds: number; mistakes: number; hints: number;
  finished_at: Generated<Date | null>; // empty for scores from before this was kept
};
/** The name a player shows on the scoreboard, kept apart from the one on their sign-in account. */
type PlayerRow = { user_id: string; name: string };
export type Database = { score: ScoreRow; player: PlayerRow };

/** Uses the Postgres database in DATABASE_URL. Without one, development keeps its data in the .data folder. */
function connect() {
  const url = process.env.DATABASE_URL;
  if (url) return new Kysely<Database>({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: url, max: 5 }) }) });
  if (process.env.NODE_ENV === 'production') throw new Error('Set DATABASE_URL to a Postgres database.');
  return new Kysely<Database>({
    dialect: new PGliteDialect({
      pglite: async () => {
        const { PGlite } = await import('@electric-sql/pglite');
        return new PGlite('.data');
      },
    }),
  });
}

// Next.js reloads modules while you edit, and the .data folder can only be opened once.
const kept = globalThis as { sudokuDb?: Kysely<Database> };
export const getDb = () => (kept.sudokuDb ??= connect());

/** Needs the sign-in tables to exist already. */
export async function createTables() {
  const db = getDb();
  await db.schema
    .createTable('score')
    .ifNotExists()
    .addColumn('user_id', 'text', (c) => c.notNull().references('user.id').onDelete('cascade'))
    .addColumn('level', 'integer', (c) => c.notNull())
    .addColumn('points', 'integer', (c) => c.notNull())
    .addColumn('seconds', 'integer', (c) => c.notNull())
    .addColumn('mistakes', 'integer', (c) => c.notNull())
    .addPrimaryKeyConstraint('score_pkey', ['user_id', 'level'])
    .execute();
  // Columns added after the first scores were saved.
  await sql`alter table score add column if not exists hints integer not null default 0`.execute(db);
  await sql`alter table score add column if not exists finished_at timestamptz`.execute(db);
  await sql`alter table score alter column finished_at set default now()`.execute(db);
  await db.schema
    .createTable('player')
    .ifNotExists()
    .addColumn('user_id', 'text', (c) => c.primaryKey().references('user.id').onDelete('cascade'))
    .addColumn('name', 'text', (c) => c.notNull())
    .execute();
}
