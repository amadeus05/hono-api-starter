import type { Context } from 'hono';
import type { AppEnv } from '../../../env';
import { BaseController } from '../../../core/BaseController';
import { AuthorizationException } from '../../../core/AuthorizationException';
import { MediaService } from '../../Services/MediaService';
import { MediaPolicy } from '../Policies/MediaPolicy';
import { MediaResource } from '../Resources/MediaResource';
import type { UploadMediaDto } from '../Requests/MediaRequests';

export class MediaController extends BaseController {
    upload = async (c: Context<AppEnv>) => {
        const service = this.container(c).resolve(MediaService);
        const files = await service.upload(
            this.validated<UploadMediaDto>(c, 'form'),
            this.userId(c),
        );
        return c.json(MediaResource.collection(files), 201);
    };

    show = async (c: Context<AppEnv>) => {
        const item = await this.authorizedMedia(c, 'show');
        return c.json(new MediaResource(item).toJSON());
    };

    file = async (c: Context<AppEnv>) => {
        const item = await this.authorizedMedia(c, 'show');
        const bytes = await this.container(c).resolve(MediaService).read(item);
        return c.body(Uint8Array.from(bytes), 200, {
            'Content-Type': item.mimeType,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
        });
    };

    delete = async (c: Context<AppEnv>) => {
        const item = await this.authorizedMedia(c, 'update');
        await this.container(c).resolve(MediaService).delete(item);
        return c.body(null, 204);
    };

    private async authorizedMedia(c: Context<AppEnv>, action: 'show' | 'update') {
        const container = this.container(c);
        const item = await container.resolve(MediaService).findById(this.id(c));
        if (!(await container.resolve(MediaPolicy).allows(action, this.user(c), item))) {
            throw new AuthorizationException(action);
        }
        return item;
    }
}
