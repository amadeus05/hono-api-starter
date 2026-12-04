import type { Context } from 'hono';
import { BaseController } from '../../../core/BaseController';
import type { AppEnv } from '../../../env';
import { AttachmentService } from '../../Services/AttachmentService';
import type { AttachmentUpdate, AttachmentUpload } from '../Requests/AttachmentRequests';
import type { IdeaFieldChanges } from '../Requests/FieldRequests';

export class AttachmentController extends BaseController {
    private service(c: Context<AppEnv>) {
        return this.container(c).resolve(AttachmentService);
    }

    list = async (c: Context<AppEnv>) => {
        c.header('Cache-Control', 'private, no-store');
        return c.json({ data: await this.service(c).list(this.userId(c), this.id(c)) });
    };

    upload = async (c: Context<AppEnv>) => {
        const upload = c.get('valid_query') as AttachmentUpload;
        c.header('Cache-Control', 'private, no-store');
        return c.json(
            await this.service(c).upload(this.userId(c), this.id(c), upload, c.req.raw),
            201,
        );
    };

    update = async (c: Context<AppEnv>) => {
        const { attachmentId } = this.validated<{ attachmentId: number }>(c, 'param');
        c.header('Cache-Control', 'private, no-store');
        return c.json(
            await this.service(c).update(
                this.userId(c),
                this.id(c),
                attachmentId,
                this.validated<AttachmentUpdate>(c),
            ),
        );
    };

    delete = async (c: Context<AppEnv>) => {
        const { attachmentId } = this.validated<{ attachmentId: number }>(c, 'param');
        await this.service(c).delete(this.userId(c), this.id(c), attachmentId);
        return c.body(null, 204);
    };

    updateTags = async (c: Context<AppEnv>) => {
        const { attachmentId } = this.validated<{ attachmentId: number }>(c, 'param');
        const { tagIds } = this.validated<{ tagIds: number[] }>(c);
        c.header('Cache-Control', 'private, no-store');
        return c.json(
            await this.service(c).setTags(this.userId(c), this.id(c), attachmentId, tagIds),
        );
    };

    updateFields = async (c: Context<AppEnv>) => {
        const { attachmentId } = this.validated<{ attachmentId: number }>(c, 'param');
        c.header('Cache-Control', 'private, no-store');
        return c.json(
            await this.service(c).setFields(
                this.userId(c),
                this.id(c),
                attachmentId,
                this.validated<IdeaFieldChanges>(c),
            ),
        );
    };

    file = async (c: Context<AppEnv>) =>
        this.service(c).serve(
            this.id(c),
            c.req.query('ticket'),
            c.req.raw,
            c.req.query('download') === '1',
        );
}
