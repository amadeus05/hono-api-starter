import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { ideas, scriptVariants } from './ideas';
import { media } from './media';

export const animations = sqliteTable(
    'animations',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        variantId: integer('variant_id').references(() => scriptVariants.id, {
            onDelete: 'set null',
        }),
        label: text('label').notNull(),
    },
    (table) => ({
        byIdea: index('animations_idea_idx').on(table.ideaId, table.id),
        byVariant: index('animations_variant_idx').on(table.variantId),
    }),
);

export const animationVersions = sqliteTable(
    'animation_versions',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        animationId: integer('animation_id')
            .notNull()
            .references(() => animations.id, { onDelete: 'cascade' }),
        mediaId: integer('media_id')
            .notNull()
            .unique()
            .references(() => media.id, { onDelete: 'cascade' }),
        number: integer('number').notNull(),
        note: text('note').notNull().default(''),
        current: integer('current', { mode: 'boolean' }).notNull().default(false),
    },
    (table) => ({
        versionNumber: uniqueIndex('animation_versions_number_idx').on(
            table.animationId,
            table.number,
        ),
        currentVersion: uniqueIndex('animation_versions_current_idx')
            .on(table.animationId)
            .where(sql`${table.current} = 1`),
    }),
);
