import type { Context } from 'hono';
import { BaseController } from '../../../core/BaseController';
import type { Tag } from '../../../database/schema/tags';
import type { AppEnv } from '../../../env';
import { TagService } from '../../Services/TagService';

export class TagController extends BaseController {
    private service(c: Context<AppEnv>) {
        return new TagService(this.container(c).db, this.userId(c));
    }

    index = async (c: Context<AppEnv>) => c.json({ data: await this.service(c).list() });

    store = async (c: Context<AppEnv>) =>
        c.json(await this.service(c).create(this.validated<Omit<Tag, 'id'>>(c)), 201);

    update = async (c: Context<AppEnv>) =>
        c.json(
            await this.service(c).update(this.id(c), this.validated<Partial<Omit<Tag, 'id'>>>(c)),
        );

    delete = async (c: Context<AppEnv>) => {
        await this.service(c).delete(this.id(c));
        return c.body(null, 204);
    };
}
