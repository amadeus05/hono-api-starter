import { Hono } from 'hono';
import type { AppEnv } from './env';
import type { Container } from './core/container';
import { apiErrorHandler } from './core/apiErrorHandler';
import { createApiRoutes } from './routes/api';

export function createApp(container: Container) {
    const app = new Hono<AppEnv>();
    app.onError(apiErrorHandler);
    app.notFound((c) => c.json({ code: 'RESOURCE_NOT_FOUND', message: 'Resource not found' }, 404));
    app.use('*', async (c, next) => {
        c.set('container', container);
        await next();
    });
    app.get('/health', (c) => c.json({ status: 'ok' }));
    app.route('/api/v1', createApiRoutes(container.config));
    return app;
}
