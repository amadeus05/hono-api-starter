import {
    index,
    integer,
    primaryKey,
    real,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { ideas, scriptVariants } from './ideas';
import { ideaAttachments } from './ideaAttachments';
import { users } from './users';

export const fieldKinds = ['text', 'number', 'date', 'boolean', 'select', 'link'] as const;
export type FieldOption = { id: string; label: string };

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
        options: text('options', { mode: 'json' }).$type<FieldOption[]>().notNull().default([]),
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
        recordId: integer('idea_id')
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
        key: primaryKey({ columns: [table.recordId, table.fieldId] }),
        textLookup: index('idea_fields_text_idx').on(
            table.fieldId,
            table.textValue,
            table.recordId,
        ),
        numberLookup: index('idea_fields_number_idx').on(
            table.fieldId,
            table.numberValue,
            table.recordId,
        ),
    }),
);

export const attachmentFieldValues = sqliteTable(
    'attachment_field_values',
    {
        recordId: integer('attachment_id')
            .notNull()
            .references(() => ideaAttachments.id, { onDelete: 'cascade' }),
        fieldId: integer('field_id')
            .notNull()
            .references(() => customFields.id, { onDelete: 'cascade' }),
        textValue: text('text_value'),
        normalizedText: text('normalized_text'),
        numberValue: real('number_value'),
    },
    (table) => ({
        key: primaryKey({ columns: [table.recordId, table.fieldId] }),
        textLookup: index('attachment_fields_text_idx').on(
            table.fieldId,
            table.textValue,
            table.recordId,
        ),
        numberLookup: index('attachment_fields_number_idx').on(
            table.fieldId,
            table.numberValue,
            table.recordId,
        ),
    }),
);

export const scriptFieldValues = sqliteTable(
    'script_field_values',
    {
        recordId: integer('variant_id')
            .notNull()
            .references(() => scriptVariants.id, { onDelete: 'cascade' }),
        fieldId: integer('field_id')
            .notNull()
            .references(() => customFields.id, { onDelete: 'cascade' }),
        textValue: text('text_value'),
        normalizedText: text('normalized_text'),
        numberValue: real('number_value'),
    },
    (table) => ({
        key: primaryKey({ columns: [table.recordId, table.fieldId] }),
        byField: index('script_fields_field_idx').on(table.fieldId),
    }),
);

export type CustomField = Pick<
    typeof customFields.$inferSelect,
    'id' | 'name' | 'kind' | 'options'
>;
export type FieldValue = string | number | boolean;
