import { and, asc, eq, gte, inArray, lt, lte, or, sql } from 'drizzle-orm';
import type { Container } from '../../core/container';
import { scheduledJobs } from '../../database/schema/scheduled_jobs';

export type JobHandlers = ReadonlyMap<string, (payload: unknown) => Promise<void>>;

const maxAttempts = 5;
const leaseMs = 60_000;

export class Scheduler {
    constructor(private readonly container: Container) {}

    async enqueue(type: string, payload: unknown, availableAt = Date.now()) {
        if (!this.container.config.JOBS_ENABLED) throw new Error('Scheduled jobs are disabled');
        const [job] = await this.container.db
            .insert(scheduledJobs)
            .values({ type, payload, availableAt })
            .returning({ id: scheduledJobs.id });
        return job.id;
    }

    async runDue(handlers: JobHandlers, limit = 10) {
        if (!this.container.config.JOBS_ENABLED) return 0;
        const db = this.container.db;
        const jobs = scheduledJobs;
        const now = Date.now();

        await db
            .update(jobs)
            .set({ state: 'failed', finishedAt: now, leaseUntil: null, leaseToken: null })
            .where(
                and(
                    eq(jobs.state, 'running'),
                    lte(jobs.leaseUntil, now),
                    gte(jobs.attempts, maxAttempts),
                ),
            );

        let processed = 0;
        for (; processed < limit; processed++) {
            const claimedAt = Date.now();
            const leaseToken = crypto.randomUUID();
            const candidate = db
                .select({ id: jobs.id })
                .from(jobs)
                .where(
                    and(
                        lt(jobs.attempts, maxAttempts),
                        or(
                            and(eq(jobs.state, 'pending'), lte(jobs.availableAt, claimedAt)),
                            and(eq(jobs.state, 'running'), lte(jobs.leaseUntil, claimedAt)),
                        ),
                    ),
                )
                .orderBy(asc(jobs.availableAt), asc(jobs.id))
                .limit(1);
            const [job] = await db
                .update(jobs)
                .set({
                    state: 'running',
                    attempts: sql`${jobs.attempts} + 1`,
                    leaseUntil: claimedAt + leaseMs,
                    leaseToken,
                })
                .where(eq(jobs.id, candidate))
                .returning();
            if (!job) break;

            const lease = and(eq(jobs.id, job.id), eq(jobs.leaseToken, leaseToken));
            try {
                const handler = handlers.get(job.type);
                if (!handler) throw new Error(`Unknown job type: ${job.type}`);
                await handler(job.payload);
            } catch (error) {
                console.error(`Job ${job.id} failed on attempt ${job.attempts}`, error);
                const terminal = job.attempts >= maxAttempts;
                await db
                    .update(jobs)
                    .set({
                        state: terminal ? 'failed' : 'pending',
                        availableAt: Date.now() + 5_000 * 2 ** (job.attempts - 1),
                        finishedAt: terminal ? Date.now() : null,
                        leaseUntil: null,
                        leaseToken: null,
                    })
                    .where(lease);
                continue;
            }

            await db
                .update(jobs)
                .set({
                    state: 'completed',
                    finishedAt: Date.now(),
                    leaseUntil: null,
                    leaseToken: null,
                })
                .where(lease);
        }

        return processed;
    }

    async pruneFinished(before: number) {
        const jobs = scheduledJobs;
        await this.container.db
            .delete(jobs)
            .where(and(inArray(jobs.state, ['completed', 'failed']), lte(jobs.finishedAt, before)));
    }
}
