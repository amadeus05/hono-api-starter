import { drizzle as drizzleD1, type AnyD1Database } from 'drizzle-orm/d1';
import { createApp } from './app';
import { readConfig } from './config';
import { Container } from './core/container';
import { studioEntryPath } from './routes/studioEntry';
import { openTurso } from './infrastructure/storage/turso';

interface WorkerEnv {
    ASSETS: { fetch(request: Request): Promise<Response> };
    DB?: AnyD1Database;
    DB_DRIVER?: string;
    TURSO_DATABASE_URL?: string;
    TURSO_AUTH_TOKEN?: string;
    JWT_SECRET: string;
    REGISTRATION_ENABLED?: string;
    CLOUDINARY_URL?: string;
    CLOUDINARY_CLOUD_NAME?: string;
    CLOUDINARY_API_KEY?: string;
    CLOUDINARY_API_SECRET?: string;
    AUTH_PROVIDERS?: string;
    TELEGRAM_BOT_TOKEN?: string;
    RBAC_ENABLED?: string;
    ENCRYPTION_KEY?: string;
}

function notFound() {
    return Response.json(
        { code: 'RESOURCE_NOT_FOUND', message: 'Resource not found' },
        { status: 404 },
    );
}

export default {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
        const url = new URL(request.url);
        const path = url.pathname;

        if (request.method === 'GET' || request.method === 'HEAD') {
            if (path === '/')
                return Response.redirect(new URL(studioEntryPath(url.searchParams), url));
            if (path === '/studio') {
                url.pathname = '/studio/';
                return Response.redirect(url);
            }
            if (path.startsWith('/studio/') && !path.startsWith('/studio/assets/')) {
                url.pathname = '/studio/index.html';
                url.search = '';
                return env.ASSETS.fetch(new Request(url, request));
            }
            if (path.startsWith('/studio/assets/') || path.startsWith('/workspace/')) {
                return env.ASSETS.fetch(request);
            }
        }

        if (path !== '/health' && path !== '/api/v1' && !path.startsWith('/api/v1/'))
            return notFound();

        const { ASSETS, DB, ...vars } = env;
        const driver = vars.DB_DRIVER ?? 'turso';
        if (
            driver === 'd1'
                ? !DB
                : driver !== 'turso' ||
                  !vars.TURSO_DATABASE_URL?.trim() ||
                  !vars.TURSO_AUTH_TOKEN?.trim()
        ) {
            console.error(
                '[Worker] Expected a D1 binding or Turso credentials for the selected database driver',
            );
            return Response.json(
                { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' },
                { status: 503 },
            );
        }

        const config = readConfig({
            ...vars,
            DB_DRIVER: driver,
            REGISTRATION_ENABLED: vars.REGISTRATION_ENABLED ?? 'false',
            MEDIA_STORAGE: 'cloudinary',
        });
        if (driver === 'd1' && DB) {
            const db = drizzleD1(DB);
            const app = createApp(new Container(db, config));
            return app.fetch(request, env);
        }
        const database = openTurso(config);
        try {
            const app = createApp(new Container(database.db, config));
            return await app.fetch(request, env);
        } finally {
            database.close();
        }
    },
};
