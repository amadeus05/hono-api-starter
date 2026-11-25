import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const media = sqliteTable(
    'media',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        modelType: text('model_type'),
        modelId: integer('model_id'),
        collectionName: text('collection_name').notNull().default('default'),
        position: integer('position').notNull().default(0),
        name: text('name').notNull(),
        fileName: text('file_name').notNull().unique(),
        mimeType: text('mime_type').notNull(),
        disk: text('disk').notNull().default('local'),
        size: integer('size').notNull(),
        customProperties: text('custom_properties', { mode: 'json' })
            .$type<Record<string, unknown>>()
            .notNull()
            .default({}),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => ({
        mediableIndex: index('mediable_idx').on(
            table.modelType,
            table.modelId,
            table.collectionName,
        ),
        pendingIndex: index('media_pending_idx').on(
            table.modelType,
            table.modelId,
            table.createdAt,
        ),
    }),
);

export type Media = typeof media.$inferSelect;
