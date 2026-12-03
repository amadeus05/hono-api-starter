import {
    index,
    integer,
    primaryKey,
    real,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { ideas } from './ideas';
import { users } from './users';

export const fieldKinds = ['text', 'number', 'date', 'boolean', 'select', 'link'] as const;

export const customFields = sqliteTable(
    'custom_fields',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        ownerId: integer('owner_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        name: text('name').notNull(),
        normalizedName: text('normalized_name').notNull(),
        kind: text('kind', { enum: fieldKinds }).notNull(),
        options: text('options', { mode: 'json' }).$type<string[]>().notNull().default([]),
    },
    (table) => ({
        ownerName: uniqueIndex('custom_fields_owner_name_uidx').on(
            table.ownerId,
            table.normalizedName,
        ),
    }),
);

export const ideaFieldValues = sqliteTable(
    'idea_field_values',
    {
        ideaId: integer('idea_id')
            .notNull()
            .references(() => ideas.id, { onDelete: 'cascade' }),
        fieldId: integer('field_id')
            .notNull()
            .references(() => customFields.id, { onDelete: 'cascade' }),
        textValue: text('text_value'),
        normalizedText: text('normalized_text'),
        numberValue: real('number_value'),
    },
    (table) => ({
        key: primaryKey({ columns: [table.ideaId, table.fieldId] }),
        textLookup: index('idea_fields_text_idx').on(table.fieldId, table.textValue, table.ideaId),
        numberLookup: index('idea_fields_number_idx').on(
            table.fieldId,
            table.numberValue,
            table.ideaId,
        ),
    }),
);

export type CustomField = Pick<
    typeof customFields.$inferSelect,
    'id' | 'name' | 'kind' | 'options'
>;
export type FieldValue = string | number | boolean;
