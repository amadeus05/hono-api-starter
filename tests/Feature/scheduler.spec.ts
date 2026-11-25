import { eq } from 'drizzle-orm';
import { afterEach, expect, it, vi } from 'vitest';
import { scheduledJobs } from '../../src/database/schema/scheduled_jobs';
import { Scheduler } from '../../src/infrastructure/scheduler/Scheduler';
import { testApp } from '../helpers/testApp';

let test: Awaited<ReturnType<typeof testApp>>;
afterEach(() => test?.close());

it('claims due jobs once and leaves future jobs pending', async () => {
    test = await testApp({ JOBS_ENABLED: 'true' });
    const scheduler = test.container.resolve(Scheduler);
    await scheduler.enqueue('example', { name: 'due' });
    await scheduler.enqueue('example', { name: 'future' }, Date.now() + 60_000);
    const handler = vi.fn(async () => {});
    const handlers = new Map([['example', handler]]);
    await Promise.all([scheduler.runDue(handlers), scheduler.runDue(handlers)]);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ name: 'due' });
    const rows = await test.container.db.select().from(scheduledJobs).orderBy(scheduledJobs.id);
    expect(rows.map(({ state }) => state)).toEqual(['completed', 'pending']);
});

it('retries a failed job and recovers an expired lease', async () => {
    test = await testApp({ JOBS_ENABLED: 'true' });
    const scheduler = test.container.resolve(Scheduler);
    const id = await scheduler.enqueue('example', {});
    const handler = vi.fn(async () => {}).mockRejectedValueOnce(new Error('Temporary failure'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        await scheduler.runDue(new Map([['example', handler]]));
        const [retry] = await test.container.db
            .select()
            .from(scheduledJobs)
            .where(eq(scheduledJobs.id, id));
        expect(retry).toMatchObject({ state: 'pending', attempts: 1 });
        expect(retry.availableAt).toBeGreaterThan(Date.now());

        await test.container.db
            .update(scheduledJobs)
            .set({ state: 'running', leaseUntil: Date.now() - 1, leaseToken: 'old-worker' })
            .where(eq(scheduledJobs.id, id));
        await scheduler.runDue(new Map([['example', handler]]));
        const [completed] = await test.container.db
            .select()
            .from(scheduledJobs)
            .where(eq(scheduledJobs.id, id));
        expect(completed).toMatchObject({ state: 'completed', attempts: 2, leaseToken: null });
    } finally {
        log.mockRestore();
    }
});
