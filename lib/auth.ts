import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { createDailyTables } from './daily';
import { createTables, getDb } from './db';

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BETTER_AUTH_SECRET, BETTER_AUTH_URL, NODE_ENV } = process.env;

/** False until the keys are in .env.local. The game works either way. */
export const signInReady = !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && (BETTER_AUTH_SECRET || NODE_ENV !== 'production'));

export function getSecret(): string {
  if (BETTER_AUTH_SECRET) return BETTER_AUTH_SECRET;
  if (NODE_ENV === 'production') throw new Error('Set BETTER_AUTH_SECRET to a long random string.');
  return 'only-for-development-on-your-own-computer';
}

async function setUp() {
  const auth = betterAuth({
    baseURL: BETTER_AUTH_URL ?? 'http://localhost:3000',
    secret: getSecret(),
    database: { db: getDb(), type: 'postgres' },
    socialProviders: signInReady
      ? { google: { clientId: GOOGLE_CLIENT_ID!, clientSecret: GOOGLE_CLIENT_SECRET!, prompt: 'select_account' } }
      : {},
    user: { deleteUser: { enabled: true } }, // takes their scores with it
  });
  // Creates whatever tables are missing, so a new database needs no separate step.
  await (await getMigrations(auth.options)).runMigrations();
  await createTables();
  await createDailyTables();
  return auth;
}

let started: ReturnType<typeof setUp> | undefined;
/** Sign-in, with the database ready to use. */
export function getAuth() {
  started ??= setUp().catch((error) => {
    started = undefined; // try again on the next request
    throw error;
  });
  return started;
}

export async function getUser(request: Request) {
  const session = await (await getAuth()).api.getSession({ headers: request.headers });
  return session?.user ?? null;
}
