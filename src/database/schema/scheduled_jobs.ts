import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const scheduledJobs = sqliteTable(
    'scheduled_jobs',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        type: text('type').notNull(),
        payload: text('payload', { mode: 'json' }).$type<unknown>().notNull(),
        state: text('state', { enum: ['pending', 'running', 'completed', 'failed'] })
            .notNull()
            .default('pending'),
        attempts: integer('attempts').notNull().default(0),
        availableAt: integer('available_at').notNull(),
        leaseUntil: integer('lease_until'),
        leaseToken: text('lease_token'),
        finishedAt: integer('finished_at'),
    },
    (table) => ({
        ready: index('scheduled_jobs_ready_idx').on(table.state, table.availableAt),
        leased: index('scheduled_jobs_lease_idx').on(table.state, table.leaseUntil),
    }),
);
