import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const roles = sqliteTable('roles', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    permissions: text('permissions', { mode: 'json' }).$type<string[]>().notNull(),
});
