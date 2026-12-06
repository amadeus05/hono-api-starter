import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable } from 'drizzle-orm/sqlite-core';

export const writeAssertions = sqliteTable(
    'write_assertions',
    { valid: integer('valid').notNull() },
    (table) => ({ valid: check('studio_write_precondition', sql`${table.valid} = 1`) }),
);
