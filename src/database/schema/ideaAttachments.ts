import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { ideas, scriptVariants } from './ideas';
import { media } from './media';

export const ideaAttachments = sqliteTable(
    'idea_attachments',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        variantId: integer('variant_id').references(() => scriptVariants.id, {
            onDelete: 'set null',
        }),
        mediaId: integer('media_id')
            .notNull()
            .unique()
            .references(() => media.id, { onDelete: 'cascade' }),
        note: text('note').notNull().default(''),
    },
    (table) => ({
        byIdea: index('idea_attachments_idea_idx').on(table.ideaId, table.id),
        byVariant: index('idea_attachments_variant_idx').on(table.variantId),
    }),
);
