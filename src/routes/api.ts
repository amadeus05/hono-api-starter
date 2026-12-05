import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from '../env';
import type { Config } from '../config';
import { AuthController } from '../app/Http/Controllers/AuthController';
import { MediaController } from '../app/Http/Controllers/MediaController';
import { UserController } from '../app/Http/Controllers/UserController';
import { TagController } from '../app/Http/Controllers/TagController';
import { AttachmentController } from '../app/Http/Controllers/AttachmentController';
import { AnimationController } from '../app/Http/Controllers/AnimationController';
import { FieldController } from '../app/Http/Controllers/FieldController';
import { FieldUpdateSchema, FieldWriteSchema } from '../app/Http/Requests/FieldRequests';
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
import { TagSchema, UpdateTagSchema } from '../app/Http/Requests/IdeaRequests';

export function createApiRoutes(config: Config) {
    const api = new Hono<AppEnv>();
    const auth = new AuthController();
    const users = new UserController();
    const media = new MediaController();
    const tags = new TagController();
    const fields = new FieldController();
    const attachments = new AttachmentController();
    api.on(['GET', 'HEAD'], '/idea-files/:id', attachments.file);
    api.get('/animation-files/:id', new AnimationController().file);

    api.use('/auth/*', bodyLimit({ maxSize: 16 * 1024 }));
    api.post('/auth/session', auth.refresh);
    api.delete('/auth/session', auth.logout);
    api.get('/auth/settings', (c) =>
        c.json(
            {
                registrationEnabled:
                    config.REGISTRATION_ENABLED && config.AUTH_PROVIDERS.includes('password'),
            },
            200,
            { 'Cache-Control': 'no-store' },
        ),
    );
    if (config.AUTH_PROVIDERS.includes('password')) {
        if (config.REGISTRATION_ENABLED) {
            api.post('/auth/register', validate(RegisterSchema, 'json'), auth.register);
        } else {
            api.post('/auth/register', (c) =>
                c.json({ code: 'REGISTRATION_DISABLED', message: 'Registration is disabled' }, 403),
            );
        }
        api.post('/auth/login', validate(LoginSchema, 'json'), auth.login);
    }
    if (config.AUTH_PROVIDERS.includes('telegram')) {
        api.post('/auth/telegram', validate(TelegramLoginSchema, 'json'), auth.telegram);
    }

    const authRoutes = new Hono<AppEnv>();
    authRoutes.use('/users/*', jwtAuth);
    authRoutes.use('/tags/*', jwtAuth);
    const tagBody = bodyLimit({ maxSize: 8 * 1024 });
    authRoutes.get('/tags', tags.index);
    authRoutes.post('/tags', tagBody, validate(TagSchema), tags.store);
    authRoutes.patch('/tags/:id', tagBody, validate(UpdateTagSchema), tags.update);
    authRoutes.delete('/tags/:id', tags.delete);
    authRoutes.use('/fields/*', jwtAuth);
    const fieldBody = bodyLimit({ maxSize: 32 * 1024 });
    authRoutes.get('/fields', fields.index);
    authRoutes.post('/fields', fieldBody, validate(FieldWriteSchema), fields.store);
    authRoutes.patch('/fields/:id', fieldBody, validate(FieldUpdateSchema), fields.update);
    authRoutes.delete('/fields/:id', fields.delete);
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
