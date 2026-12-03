import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from '../env';
import type { Config } from '../config';
import { AuthController } from '../app/Http/Controllers/AuthController';
import { MediaController } from '../app/Http/Controllers/MediaController';
import { UserController } from '../app/Http/Controllers/UserController';
import { jwtAuth } from '../app/Http/Middlewares/jwtAuth';
import {
    LoginSchema,
    RegisterSchema,
    TelegramLoginSchema,
} from '../app/Http/Requests/AuthRequests';
import { UploadMediaSchema } from '../app/Http/Requests/MediaRequests';
import { UpdateUserSchema } from '../app/Http/Requests/UserRequests';
import { registerApiResource } from '../core/resource';
import { validate } from '../core/validate';
import { createIdeaRoutes } from './ideas';

export function createApiRoutes(config: Config) {
    const api = new Hono<AppEnv>();
    const auth = new AuthController();
    const users = new UserController();
    const media = new MediaController();

    api.use('/auth/*', bodyLimit({ maxSize: 16 * 1024 }));
    if (config.AUTH_PROVIDERS.includes('password')) {
        api.post('/auth/register', validate(RegisterSchema, 'json'), auth.register);
        api.post('/auth/login', validate(LoginSchema, 'json'), auth.login);
    }
    if (config.AUTH_PROVIDERS.includes('telegram')) {
        api.post('/auth/telegram', validate(TelegramLoginSchema, 'json'), auth.telegram);
    }

    const authRoutes = new Hono<AppEnv>();
    authRoutes.use('/users/*', jwtAuth);
    authRoutes.get('/users/me', users.me);
    authRoutes.use('/media/*', jwtAuth);
    authRoutes.post(
        '/media',
        bodyLimit({ maxSize: 2 * 1024 * 1024 }),
        validate(UploadMediaSchema, 'form'),
        media.upload,
    );
    authRoutes.get('/media/:id', media.show);
    authRoutes.get('/media/:id/file', media.file);
    authRoutes.delete('/media/:id', media.delete);
    registerApiResource(authRoutes, '/users', users, {
        only: config.RBAC_ENABLED
            ? ['index', 'show', 'update', 'delete']
            : ['show', 'update', 'delete'],
        update: [bodyLimit({ maxSize: 8 * 1024 }), validate(UpdateUserSchema, 'json')],
    });
    api.route('/', authRoutes);
    api.route('/ideas', createIdeaRoutes());
    return api;
}
