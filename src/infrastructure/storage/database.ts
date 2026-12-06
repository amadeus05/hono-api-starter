import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import type { DatabaseConfig } from './databaseConfig';
import type { LibSqlConnection } from './DatabaseConnection';
import { openTurso } from './turso';

export async function openConfiguredDatabase(config: DatabaseConfig): Promise<LibSqlConnection> {
    if (config.DB_DRIVER === 'turso') return openTurso(config);
    if (config.DB_DRIVER === 'd1') throw new Error('DB_DRIVER=d1 requires a Worker D1 binding');
    if (!config.DATABASE_URL.startsWith('file:')) {
        throw new Error('DATABASE_URL must use file: with DB_DRIVER=sqlite');
    }
    return openDatabase(config.DATABASE_URL);
}

export async function openDatabase(url: string): Promise<LibSqlConnection> {
    if (url.startsWith('file:') && url !== 'file::memory:') {
        const path = url.startsWith('file://') ? fileURLToPath(url) : url.slice(5);
        mkdirSync(dirname(path), { recursive: true });
    }

    const client = createClient({ url });
    try {
        await client.execute('PRAGMA foreign_keys = ON');
        return { db: drizzle(client), close: () => client.close() };
    } catch (error) {
        client.close();
        throw error;
    }
}
