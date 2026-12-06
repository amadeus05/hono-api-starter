import { sql, type SQL } from 'drizzle-orm';
import type { BatchItem, BatchResponse } from 'drizzle-orm/batch';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { AppException } from '../core/AppException';
import type { AnySqliteDatabase } from '../core/BaseCrudService';
import { writeAssertions } from './schema/writeAssertions';

export function idsIn(column: SQLiteColumn, ids: readonly number[]) {
    return sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`;
}

// A failed predicate inserts an invalid row and rolls back the batch. A valid one inserts nothing.
export function assertWrite(db: AnySqliteDatabase, condition: SQL) {
    return db.insert(writeAssertions).select(sql`select 0 where not coalesce((${condition}), 0)`);
}

export function isDatabaseError(error: unknown, message: string): boolean {
    if (!(error instanceof Error)) return false;
    return (
        error.message.includes(message) ||
        (error.cause !== error && isDatabaseError(error.cause, message))
    );
}

export async function atomicWrite<
    T extends readonly [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]],
>(
    db: AnySqliteDatabase,
    statements: T,
    conflict = () => new AppException('Data changed. Try again.', 409),
): Promise<BatchResponse<T>> {
    try {
        return await db.batch(statements);
    } catch (error) {
        if (isDatabaseError(error, 'studio_write_precondition')) throw conflict();
        throw error;
    }
}
