import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';

const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');
const MIGRATION_LOCK_KEY = 0x434d4150; // "CMAP"

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

async function loadEnvFileIfPresent(): Promise<void> {
  const envPath = path.resolve(process.cwd(), '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

/**
 * Применяет ещё не выполненные SQL-миграции из каталога migrations/ по порядку имён.
 * Каждая миграция выполняется в отдельной транзакции; параллельный запуск
 * защищён advisory lock PostgreSQL.
 */
export async function runMigrations(
  databaseUrl: string,
  migrationsDir: string = DEFAULT_MIGRATIONS_DIR,
): Promise<MigrationResult> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  let lockAcquired = false;

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    lockAcquired = true;

    const files = (await readdir(migrationsDir))
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const existing = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const alreadyApplied = new Set(existing.rows.map((row) => row.name));

    const applied: string[] = [];
    const skipped: string[] = [];

    for (const file of files) {
      if (alreadyApplied.has(file)) {
        skipped.push(file);
        continue;
      }

      const sql = await readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Migration ${file} failed: ${message}`, { cause: error });
      }
    }

    return { applied, skipped };
  } finally {
    if (lockAcquired) {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => undefined);
    }
    await client.end().catch(() => undefined);
  }
}

async function main(): Promise<void> {
  await loadEnvFileIfPresent();
  const databaseUrl =
    process.env.DATABASE_URL ??
    'postgres://campus_map:campus_map@localhost:5432/campus_map';
  const result = await runMigrations(databaseUrl);
  console.log(
    `Migrations applied: ${result.applied.length}${result.applied.length ? ` (${result.applied.join(', ')})` : ''}; skipped: ${result.skipped.length}`,
  );
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
