import { SQLITE_TABLES_DDL } from '../schema';
import { INVENTORY_OFFLINE_MIGRATION } from './002_inventory_offline_cache';

export interface MigrationDefinition {
  version: number;
  name: string;
  sql: string;
}

export const INITIAL_MIGRATION: MigrationDefinition = {
  version: 1,
  name: '001_initial_offline_and_sync_tables',
  sql: SQLITE_TABLES_DDL,
};

export const ALL_MIGRATIONS: MigrationDefinition[] = [INITIAL_MIGRATION, INVENTORY_OFFLINE_MIGRATION];
