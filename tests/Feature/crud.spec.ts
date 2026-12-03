import { eq, sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { expect, it } from 'vitest';
import { BaseCrudService } from '../../src/core/BaseCrudService';
import { openDatabase } from '../../src/infrastructure/storage/database';

const entries = sqliteTable('entries', {
    id: integer('id').primaryKey(),
    workspaceId: integer('workspace_id').notNull(),
    name: text('name').notNull(),
    deletedAt: integer('deleted_at'),
});

type Entry = typeof entries.$inferSelect;

class Entries extends BaseCrudService<
    typeof entries,
    Entry,
    typeof entries.$inferInsert,
    Entry & { displayName: string }
> {
    protected override scope() {
        return eq(this.table.workspaceId, 1);
    }

    protected override async loadDetails(items: Entry[]) {
        return items.map((item) => ({ ...item, displayName: item.name.toUpperCase() }));
    }
}

it('loads details for responses and reapplies the read scope to writes using a stale model', async () => {
    const { db, close } = await openDatabase('file::memory:');
    try {
        await db.run(sql`CREATE TABLE entries (
            id INTEGER PRIMARY KEY, workspace_id INTEGER NOT NULL,
            name TEXT NOT NULL, deleted_at INTEGER
        )`);
        const service = new Entries(db, entries);
        const created = await service.store({ workspaceId: 1, name: 'Draft' });
        expect(created.displayName).toBe('DRAFT');
        const entity = await service.findOrFail(created.id);
        expect(entity).not.toHaveProperty('displayName');
        expect(await service.update(entity, { name: 'Revised' })).toMatchObject({
            displayName: 'REVISED',
        });

        const [removed] = await db
            .insert(entries)
            .values({ workspaceId: 1, name: 'Removed' })
            .returning();
        await db.update(entries).set({ workspaceId: 2 }).where(eq(entries.id, entity.id));
        await db.update(entries).set({ deletedAt: 1 }).where(eq(entries.id, removed.id));

        const list = await service.index({});
        expect(list.data).toEqual([]);
        expect(list.meta.total).toBe(0);
        for (const stale of [entity, removed]) {
            await expect(service.show(stale.id)).rejects.toMatchObject({ status: 404 });
            await expect(service.update(stale, { name: 'Unexpected' })).rejects.toMatchObject({
                status: 404,
            });
            await expect(service.delete(stale)).rejects.toMatchObject({ status: 404 });
        }
        expect(await db.select().from(entries).orderBy(entries.id)).toMatchObject([
            { name: 'Revised', workspaceId: 2 },
            { name: 'Removed', deletedAt: 1 },
        ]);
    } finally {
        close();
    }
});
