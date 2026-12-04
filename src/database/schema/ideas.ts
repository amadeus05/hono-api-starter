import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './users';

export const ideaStatuses = ['inbox', 'writing', 'ready', 'producing', 'published'] as const;

export const ideas = sqliteTable(
    'ideas',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ownerId: integer('owner_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        workingTitle: text('working_title').notNull(),
        premise: text('premise').notNull().default(''),
        notes: text('notes').notNull().default(''),
        status: text('status', { enum: ideaStatuses }).notNull().default('inbox'),
        titleSearch: text('title_search').notNull(),
        premiseSearch: text('premise_search').notNull().default(''),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => ({
        ownerUpdated: index('ideas_owner_updated_idx').on(table.ownerId, table.updatedAt),
        ownerStatus: index('ideas_owner_status_idx').on(
            table.ownerId,
            table.status,
            table.updatedAt,
        ),
    }),
);

export const ideaTitleVariants = sqliteTable(
    'idea_title_variants',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        title: text('title').notNull(),
        normalizedTitle: text('normalized_title').notNull(),
    },
    (table) => ({
        uniqueTitle: uniqueIndex('idea_title_variants_idea_title_idx').on(
            table.ideaId,
            table.normalizedTitle,
        ),
    }),
);

export const scriptVariants = sqliteTable(
    'script_variants',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        label: text('label').notNull(),
        draftText: text('draft_text').notNull().default(''),
        revision: integer('revision').notNull().default(0),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => ({ byIdea: index('script_variants_idea_idx').on(table.ideaId, table.id) }),
);

export const scriptVersions = sqliteTable(
    'script_versions',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        variantId: integer('variant_id')
            .notNull()
            .references(() => scriptVariants.id, { onDelete: 'cascade' }),
        label: text('label').notNull(),
        body: text('body').notNull(),
        sourceRevision: integer('source_revision').notNull(),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => ({ byVariant: index('script_versions_variant_idx').on(table.variantId, table.id) }),
);

export type Idea = typeof ideas.$inferSelect;
export type ScriptVariant = typeof scriptVariants.$inferSelect;
