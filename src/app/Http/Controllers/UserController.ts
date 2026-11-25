import type { Context } from 'hono';
import type { AppEnv } from '../../../env';
import { BaseCrudController } from '../../../core/BaseCrudController';
import { AuthorizationException } from '../../../core/AuthorizationException';
import { UserService } from '../../Services/UserService';
import { UserPolicy } from '../Policies/UserPolicy';
import type { UpdateUserDto } from '../Requests/UserRequests';
import { UserResource } from '../Resources/UserResource';

export class UserController extends BaseCrudController<UserService> {
    getService(c: Context<AppEnv>) {
        return this.container(c).resolve(UserService);
    }

    protected getPolicy() {
        return new UserPolicy();
    }

    index = async (c: Context<AppEnv>) => {
        await this.authorize(c, 'index');
        const result = await this.getService(c).index(c.req.query());
        return c.json({
            data: UserResource.collection(result.data, this.resourceContext(c)),
            meta: result.meta,
        });
    };

    show = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.show(this.id(c), { withRelations: false });
        await this.authorize(c, 'show', entity);
        const user = await service.details(entity);
        return c.json(new UserResource(user, this.resourceContext(c)).toJSON());
    };

    me = async (c: Context<AppEnv>) => {
        const user = await this.getService(c).show(this.userId(c));
        return c.json(new UserResource(user, this.resourceContext(c)).toJSON());
    };

    store = async (_c: Context<AppEnv>): Promise<Response> => {
        throw new AuthorizationException('store');
    };

    update = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.show(this.id(c), { withRelations: false });
        await this.authorize(c, 'update', entity);
        const user = await service.updateProfile(
            entity,
            this.validated<UpdateUserDto>(c),
            this.userId(c),
        );
        return c.json(new UserResource(user, this.resourceContext(c)).toJSON());
    };

    delete = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.show(this.id(c), { withRelations: false });
        await this.authorize(c, 'delete', entity);
        await service.delete(entity.id);
        return c.body(null, 204);
    };
}
