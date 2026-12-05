import type { LibSQLDatabase } from 'drizzle-orm/libsql';

export interface DatabaseConnection<TDatabase> {
    db: TDatabase;
    close(): void;
}

export type LibSqlConnection = DatabaseConnection<LibSQLDatabase>;
