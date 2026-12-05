import { createClient } from '@libsql/client/web';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { openDatabase } from '../infrastructure/storage/database';
import { migrationsFolder } from './migrationsFolder';

function openTurso() {
    const url = process.env.TURSO_DATABASE_URL?.trim();
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
    if (!url || !authToken) throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN');
    const client = createClient({ url, authToken });
    return { db: drizzle(client), close: () => client.close() };
}

async function main() {
    const useTurso = process.argv.includes('--turso');
    const database = useTurso
        ? openTurso()
        : await openDatabase(process.env.DATABASE_URL ?? 'file:./data/starter.sqlite');
    try {
        await migrate(database.db, { migrationsFolder });
        console.info(useTurso ? 'Turso migrations applied' : 'Migrations applied');
    } finally {
        database.close();
    }
}

await main();
