import { migrate } from 'drizzle-orm/libsql/migrator';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { Container } from '../../src/core/container';
import { migrationsFolder } from '../../src/database/migrationsFolder';
import { openDatabase } from '../../src/infrastructure/storage/database';

export async function testApp(env: Record<string, string> = {}) {
    const database = await openDatabase('file::memory:');
    const mediaDirectory = await mkdtemp(join(tmpdir(), 'workapier-starter-'));
    const close = async () => {
        database.close();
        await rm(mediaDirectory, { recursive: true, force: true });
    };
    try {
        await migrate(database.db, { migrationsFolder });
        const container = new Container(
            database.db,
            readConfig({
                JWT_SECRET: 'test-secret-for-starter-tests-only',
                MEDIA_DIRECTORY: mediaDirectory,
                ...env,
            }),
        );
        return { app: createApp(container), container, close };
    } catch (error) {
        await close();
        throw error;
    }
}
