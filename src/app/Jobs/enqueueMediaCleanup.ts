import { readConfig } from '../../config';
import { Container } from '../../core/container';
import { Scheduler } from '../../infrastructure/scheduler/Scheduler';
import { openConfiguredDatabase } from '../../infrastructure/storage/database';
import { cleanPendingMedia } from './CleanPendingMedia';

const config = readConfig(process.env);
const database = await openConfiguredDatabase(config);
try {
    const id = await new Container(database.db, config)
        .resolve(Scheduler)
        .enqueue(cleanPendingMedia, { olderThanHours: 24 });
    console.info(`Job ${id} enqueued`);
} finally {
    database.close();
}
