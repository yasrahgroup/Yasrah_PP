import * as SQLite from 'expo-sqlite';
import { ALL_MIGRATIONS } from './migrations/001_initial';

export interface SqliteAdapter {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: unknown[]): Promise<{ changes: number; lastInsertRowId?: number }>;
  getFirstAsync<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null>;
  getAllAsync<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

let dbInstance: SqliteAdapter | null = null;
let initPromise: Promise<SqliteAdapter> | null = null;

export function setDatabaseAdapterForTest(adapter: SqliteAdapter | null): void {
  dbInstance = adapter;
  initPromise = null;
}

async function runMigrations(db: SqliteAdapter): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  for (const migration of ALL_MIGRATIONS) {
    const existing = await db.getFirstAsync<{ version: number }>(
      'SELECT version FROM _schema_migrations WHERE version = ?',
      migration.version
    );
    if (!existing) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migration.sql);
        await db.runAsync(
          'INSERT INTO _schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
          migration.version,
          migration.name,
          new Date().toISOString()
        );
      });
    }
  }
}

export async function getDatabase(): Promise<SqliteAdapter> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const nativeDb = await SQLite.openDatabaseAsync('yasrah_mes.db');
      const adapter: SqliteAdapter = {
        execAsync: (sql) => nativeDb.execAsync(sql),
        runAsync: (sql, ...params) => nativeDb.runAsync(sql, ...(params as SQLite.SQLiteBindValue[])),
        getFirstAsync: (sql, ...params) => nativeDb.getFirstAsync(sql, ...(params as SQLite.SQLiteBindValue[])),
        getAllAsync: (sql, ...params) => nativeDb.getAllAsync(sql, ...(params as SQLite.SQLiteBindValue[])),
        withTransactionAsync: (task) => nativeDb.withTransactionAsync(task),
      };
      await runMigrations(adapter);
      dbInstance = adapter;
      return adapter;
    })();
  }
  return initPromise;
}

export async function resetDatabaseForLogout(): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM cached_records;
      DELETE FROM offline_drafts;
      DELETE FROM sync_queue;
      DELETE FROM sync_metadata;
    `);
  });
}
