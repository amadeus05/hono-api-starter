import type { Context } from 'hono';
import type { AppEnv } from '../../../env';
import { BaseController } from '../../../core/BaseController';
import { AnimationService } from '../../Services/AnimationService';
import type { CreateAnimation, UploadAnimation } from '../Requests/AnimationRequests';

export class AnimationController extends BaseController {
    private service(c: Context<AppEnv>) {
        return this.container(c).resolve(AnimationService);
    }

    list = async (c: Context<AppEnv>) => {
        c.header('Cache-Control', 'private, no-store');
        return c.json({ data: await this.service(c).list(this.userId(c), this.id(c)) });
    };

    create = async (c: Context<AppEnv>) =>
        c.json(
            await this.service(c).create(
                this.userId(c),
                this.id(c),
                this.validated<CreateAnimation>(c),
            ),
            201,
        );

    upload = async (c: Context<AppEnv>) => {
        const { animationId } = this.validated<{ animationId: number }>(c, 'param');
        c.header('Cache-Control', 'private, no-store');
        return c.json(
            await this.service(c).upload(
                this.userId(c),
                this.id(c),
                animationId,
                c.get('valid_query') as UploadAnimation,
                c.req.raw,
            ),
            201,
        );
    };

    setCurrent = async (c: Context<AppEnv>) => {
        const { animationId, versionId } = this.validated<{
            animationId: number;
            versionId: number;
        }>(c, 'param');
        await this.service(c).setCurrent(this.userId(c), this.id(c), animationId, versionId);
        return c.body(null, 204);
    };

    file = (c: Context<AppEnv>) =>
        this.service(c).file(
            this.id(c),
            c.req.query('ticket') ?? '',
            c.req.query('download') === '1',
        );
}
