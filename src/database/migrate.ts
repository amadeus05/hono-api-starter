import { migrate } from 'drizzle-orm/libsql/migrator';
import { openConfiguredDatabase } from '../infrastructure/storage/database';
import { readDatabaseConfig } from '../infrastructure/storage/databaseConfig';
import { migrationsFolder } from './migrationsFolder';

async function main() {
    const config = readDatabaseConfig({
        ...process.env,
        DB_DRIVER: process.argv.includes('--turso') ? 'turso' : process.env.DB_DRIVER,
    });
    const database = await openConfiguredDatabase(config);
    try {
        await migrate(database.db, { migrationsFolder });
        console.info(
            config.DB_DRIVER === 'turso' ? 'Turso migrations applied' : 'Migrations applied',
        );
    } finally {
        database.close();
    }
}

await main();
