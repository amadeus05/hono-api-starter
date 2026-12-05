import { createClient } from '@libsql/client/web';
import { drizzle } from 'drizzle-orm/libsql';
import type { DatabaseConfig } from './databaseConfig';
import type { LibSqlConnection } from './DatabaseConnection';

export function openTurso(config: DatabaseConfig): LibSqlConnection {
    const url = config.TURSO_DATABASE_URL;
    const authToken = config.TURSO_AUTH_TOKEN;
    if (!url || !authToken) throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN');
    if (!['libsql:', 'https:'].includes(new URL(url).protocol)) {
        throw new Error('TURSO_DATABASE_URL must use libsql:// or https://');
    }
    const client = createClient({ url, authToken });
    return { db: drizzle(client), close: () => client.close() };
}
