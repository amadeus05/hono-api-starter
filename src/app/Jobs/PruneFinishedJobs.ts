import { z } from 'zod';
import type { Scheduler } from '../../infrastructure/scheduler/Scheduler';

export const pruneFinishedJobs = 'prune-finished-jobs';
const PayloadSchema = z.object({ retentionDays: z.number().int().min(1).max(365) });

export function createPruneFinishedJobs(scheduler: Scheduler) {
    return async (payload: unknown) => {
        const { retentionDays } = PayloadSchema.parse(payload);
        await scheduler.pruneFinished(Date.now() - retentionDays * 86_400_000);
    };
}
