import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

export async function openDatabase(url: string) {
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
