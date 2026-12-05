import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { readConfig } from './config';
import { Container } from './core/container';
import { openConfiguredDatabase } from './infrastructure/storage/database';
import { Scheduler } from './infrastructure/scheduler/Scheduler';
import { poll } from './infrastructure/scheduler/poll';
import { createPruneFinishedJobs, pruneFinishedJobs } from './app/Jobs/PruneFinishedJobs';
import { cleanPendingMedia, createCleanPendingMedia } from './app/Jobs/CleanPendingMedia';
import { MediaService } from './app/Services/MediaService';
import { studioEntryPath } from './routes/studioEntry';

const config = readConfig(process.env);
const database = await openConfiguredDatabase(config);
const container = new Container(database.db, config);
const app = createApp(container);
const workspace = fileURLToPath(new URL('../frontend/workspace/', import.meta.url));
app.get('/', (c) => c.redirect(studioEntryPath(new URL(c.req.url).searchParams)));
app.get(
    '/workspace/*',
    serveStatic({ root: workspace, rewriteRequestPath: (path) => path.replace(/^\/workspace/, '') }),
);
const studio = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
app.get('/studio', (c) => c.redirect('/studio/' + new URL(c.req.url).search));
app.get(
    '/studio/assets/*',
    serveStatic({ root: studio, rewriteRequestPath: (path) => path.replace(/^\/studio/, '') }),
    (c) => c.notFound(),
);
app.get('/studio/*', serveStatic({ path: './index.html', root: studio }), (c) =>
    c.text('Соберите студию командой npm run frontend:build.', 503),
);

const server = serve({ fetch: app.fetch, hostname: config.HOST, port: config.PORT }, (info) => {
    console.info(`Starter listening on http://${config.HOST}:${info.port}`);
});

const stopJobs = config.JOBS_ENABLED ? startJobs() : undefined;

function startJobs() {
    const scheduler = container.resolve(Scheduler);
    const handlers = new Map([
        [pruneFinishedJobs, createPruneFinishedJobs(scheduler)],
        [cleanPendingMedia, createCleanPendingMedia(container.resolve(MediaService))],
    ]);
    return poll(() => scheduler.runDue(handlers), 5_000);
}

let stopping = false;
async function stop() {
    if (stopping) return;
    stopping = true;
    await Promise.all([
        new Promise<void>((resolve) => server.close(() => resolve())),
        stopJobs?.(),
    ]);
    database.close();
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
