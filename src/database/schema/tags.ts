import {
    index,
    integer,
    primaryKey,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { ideas } from './ideas';
import { users } from './users';

export const tagColors = ['violet', 'blue', 'green', 'orange', 'pink', 'gray'] as const;

export const tags = sqliteTable(
    'tags',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ownerId: integer('owner_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        name: text('name').notNull(),
        normalizedName: text('normalized_name').notNull(),
        color: text('color', { enum: tagColors }).notNull().default('violet'),
    },
    (table) => ({
        byOwnerAndName: uniqueIndex('tags_owner_name_uidx').on(table.ownerId, table.normalizedName),
    }),
);

export const ideaTags = sqliteTable(
    'idea_tags',
    {
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        tagId: integer('tag_id')
            .notNull()
            .references(() => tags.id, { onDelete: 'cascade' }),
    },
    (table) => ({
        key: primaryKey({ columns: [table.ideaId, table.tagId] }),
        byTag: index('idea_tags_tag_idx').on(table.tagId, table.ideaId),
    }),
);

export type Tag = Pick<typeof tags.$inferSelect, 'id' | 'name' | 'color'>;
