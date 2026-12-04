import {
    index,
    integer,
    primaryKey,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { ideas, scriptVariants } from './ideas';
import { ideaAttachments } from './ideaAttachments';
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

export const attachmentTags = sqliteTable(
    'attachment_tags',
    {
        attachmentId: integer('attachment_id')
            .notNull()
            .references(() => ideaAttachments.id, { onDelete: 'cascade' }),
        tagId: integer('tag_id')
            .notNull()
            .references(() => tags.id, { onDelete: 'cascade' }),
    },
    (table) => ({
        key: primaryKey({ columns: [table.attachmentId, table.tagId] }),
        byTag: index('attachment_tags_tag_idx').on(table.tagId, table.attachmentId),
    }),
);

export const scriptTags = sqliteTable(
    'script_tags',
    {
        variantId: integer('variant_id')
            .notNull()
            .references(() => scriptVariants.id, { onDelete: 'cascade' }),
        tagId: integer('tag_id')
            .notNull()
            .references(() => tags.id, { onDelete: 'cascade' }),
    },
    (table) => ({
        key: primaryKey({ columns: [table.variantId, table.tagId] }),
        byTag: index('script_tags_tag_idx').on(table.tagId),
    }),
);

export type Tag = Pick<typeof tags.$inferSelect, 'id' | 'name' | 'color'>;
