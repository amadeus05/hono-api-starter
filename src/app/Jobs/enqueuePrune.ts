import { readConfig } from '../../config';
import { Container } from '../../core/container';
import { Scheduler } from '../../infrastructure/scheduler/Scheduler';
import { openDatabase } from '../../infrastructure/storage/database';
import { pruneFinishedJobs } from './PruneFinishedJobs';

const config = readConfig(process.env);
const database = await openDatabase(config.DATABASE_URL);
try {
    const id = await new Container(database.db, config)
        .resolve(Scheduler)
        .enqueue(pruneFinishedJobs, { retentionDays: 7 });
    console.info(`Job ${id} enqueued`);
} finally {
    database.close();
}
