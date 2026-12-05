import { createClient } from '@libsql/client/web';
import { drizzle } from 'drizzle-orm/libsql';
import { createApp } from './app';
import { readConfig } from './config';
import { Container } from './core/container';
import { studioEntryPath } from './routes/studioEntry';

interface WorkerEnv {
    ASSETS: { fetch(request: Request): Promise<Response> };
    TURSO_DATABASE_URL: string;
    TURSO_AUTH_TOKEN: string;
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

        const { ASSETS, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, ...vars } = env;
        if (!TURSO_DATABASE_URL?.trim() || !TURSO_AUTH_TOKEN?.trim()) {
            console.error('[Worker] TURSO_DATABASE_URL or TURSO_AUTH_TOKEN is missing');
            return Response.json(
                { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' },
                { status: 503 },
            );
        }

        const config = readConfig({
            ...vars,
            REGISTRATION_ENABLED: vars.REGISTRATION_ENABLED ?? 'false',
            DATABASE_URL: TURSO_DATABASE_URL,
            MEDIA_STORAGE: 'cloudinary',
        });
        const client = createClient({ url: TURSO_DATABASE_URL, authToken: TURSO_AUTH_TOKEN });
        try {
            const app = createApp(new Container(drizzle(client), config));
            return await app.fetch(request, env);
        } finally {
            client.close();
        }
    },
};
