import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';
import { roles } from './roles';
import { users } from './users';

export const userRoles = sqliteTable('user_roles', {
    userId: integer('user_id')
        .primaryKey()
        .references(() => users.id, { onDelete: 'cascade' }),
    roleId: integer('role_id')
        .notNull()
        .references(() => roles.id, { onDelete: 'cascade' }),
});
