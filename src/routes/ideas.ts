import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { IdeaController } from '../app/Http/Controllers/IdeaController';
import { AttachmentController } from '../app/Http/Controllers/AttachmentController';
import { AnimationController } from '../app/Http/Controllers/AnimationController';
import {
    AnimationParamsSchema,
    AnimationVersionParamsSchema,
    CreateAnimationSchema,
    UploadAnimationSchema,
} from '../app/Http/Requests/AnimationRequests';
import { jwtAuth } from '../app/Http/Middlewares/jwtAuth';
import {
    CreateIdeaSchema,
    CreateScriptSchema,
    IdeaQuerySchema,
    IdeaTagsSchema,
    RevisionSchema,
    SaveVersionSchema,
    ScriptLabelSchema,
    ScriptParamsSchema,
    UpdateIdeaSchema,
    UpdateScriptSchema,
    VersionParamsSchema,
} from '../app/Http/Requests/IdeaRequests';
import { registerApiResource } from '../core/resource';
import { validate } from '../core/validate';
import { IdeaFieldsSchema } from '../app/Http/Requests/FieldRequests';
import {
    AttachmentParamsSchema,
    AttachmentUploadSchema,
    AttachmentUpdateSchema,
} from '../app/Http/Requests/AttachmentRequests';
import type { AppEnv } from '../env';

export function createIdeaRoutes() {
    const routes = new Hono<AppEnv>();
    const ideas = new IdeaController();
    const attachments = new AttachmentController();
    const animation = new AnimationController();
    const ideaBody = bodyLimit({ maxSize: 64 * 1024 });
    const scriptBody = bodyLimit({ maxSize: 1024 * 1024 });
    const smallBody = bodyLimit({ maxSize: 8 * 1024 });
    const variantParams = validate(ScriptParamsSchema, 'param');
    const versionParams = validate(VersionParamsSchema, 'param');
    const scripts = '/:id/scripts';
    const variant = '/:id/scripts/:variantId';
    const versions = '/:id/scripts/:variantId/versions';
    const attachmentParams = validate(AttachmentParamsSchema, 'param');

    routes.use('*', jwtAuth);
    routes.get('/summary', ideas.summary);
    registerApiResource(routes, '/', ideas, {
        index: [validate(IdeaQuerySchema, 'query')],
        store: [ideaBody, validate(CreateIdeaSchema)],
        update: [ideaBody, validate(UpdateIdeaSchema)],
    });
    routes.get(scripts, ideas.listScripts);
    routes.post(scripts, scriptBody, validate(CreateScriptSchema), ideas.createScript);
    routes.put('/:id/tags', smallBody, validate(IdeaTagsSchema), ideas.updateTags);
    routes.get('/:id/animations', animation.list);
    routes.post('/:id/animations', smallBody, validate(CreateAnimationSchema), animation.create);
    routes.post(
        '/:id/animations/:animationId/versions',
        validate(AnimationParamsSchema, 'param'),
        validate(UploadAnimationSchema, 'query'),
        animation.upload,
    );
    routes.put(
        '/:id/animations/:animationId/versions/:versionId/current',
        validate(AnimationVersionParamsSchema, 'param'),
        animation.setCurrent,
    );
    routes.get('/:id/attachments', attachments.list);
    routes.post('/:id/attachments', validate(AttachmentUploadSchema, 'query'), attachments.upload);
    routes.patch(
        '/:id/attachments/:attachmentId',
        attachmentParams,
        smallBody,
        validate(AttachmentUpdateSchema),
        attachments.update,
    );
    routes.delete('/:id/attachments/:attachmentId', attachmentParams, attachments.delete);
    routes.put(
        '/:id/attachments/:attachmentId/tags',
        attachmentParams,
        smallBody,
        validate(IdeaTagsSchema),
        attachments.updateTags,
    );
    routes.put(
        '/:id/attachments/:attachmentId/fields',
        attachmentParams,
        bodyLimit({ maxSize: 640 * 1024 }),
        validate(IdeaFieldsSchema),
        attachments.updateFields,
    );
    routes.put(
        '/:id/fields',
        bodyLimit({ maxSize: 640 * 1024 }),
        validate(IdeaFieldsSchema),
        ideas.updateFields,
    );
    routes.get(variant, variantParams, ideas.showScript);
    routes.put(
        variant + '/fields',
        variantParams,
        bodyLimit({ maxSize: 640 * 1024 }),
        validate(IdeaFieldsSchema),
        ideas.updateScriptFields,
    );
    routes.put(
        variant + '/tags',
        variantParams,
        smallBody,
        validate(IdeaTagsSchema),
        ideas.updateScriptTags,
    );
    routes.patch(
        variant,
        variantParams,
        scriptBody,
        validate(UpdateScriptSchema),
        ideas.updateScript,
    );
    routes.put(
        `${variant}/label`,
        variantParams,
        smallBody,
        validate(ScriptLabelSchema),
        ideas.renameScript,
    );
    routes.delete(variant, variantParams, ideas.deleteScript);
    routes.get(versions, variantParams, ideas.listVersions);
    routes.post(versions, variantParams, smallBody, validate(SaveVersionSchema), ideas.saveVersion);
    routes.get(`${versions}/:versionId`, versionParams, ideas.showVersion);
    routes.patch(
        `${versions}/:versionId`,
        versionParams,
        smallBody,
        validate(ScriptLabelSchema),
        ideas.renameVersion,
    );
    routes.delete(`${versions}/:versionId`, versionParams, ideas.deleteVersion);
    routes.post(
        `${versions}/:versionId/restore`,
        versionParams,
        smallBody,
        validate(RevisionSchema),
        ideas.restoreVersion,
    );
    return routes;
}
