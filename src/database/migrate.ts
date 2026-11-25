import { migrate } from 'drizzle-orm/libsql/migrator';
import { openDatabase } from '../infrastructure/storage/database';
import { migrationsFolder } from './migrationsFolder';

async function main() {
    const database = await openDatabase(process.env.DATABASE_URL ?? 'file:./data/starter.sqlite');
    try {
        await migrate(database.db, { migrationsFolder });
        console.info('Migrations applied');
    } finally {
        database.close();
    }
}

await main();
