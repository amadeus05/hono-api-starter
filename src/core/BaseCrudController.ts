import type { Context } from 'hono';
import type { AppEnv } from '../env';
import type { BaseCrudService } from './BaseCrudService';
import type { BasePolicy } from './BasePolicy';
import type { BaseResource, ResourceContext } from './BaseResource';
import type { ResourceAction } from './resource';
import { AuthorizationException } from './AuthorizationException';
import { BaseController } from './BaseController';

type CrudService = BaseCrudService<any, any, any, any>;
type Entity<TService extends CrudService> = Awaited<ReturnType<TService['findOrFail']>>;
type Result<TService extends CrudService> = Awaited<ReturnType<TService['show']>>;

export abstract class BaseCrudController<TService extends CrudService> extends BaseController {
    abstract getService(c: Context<AppEnv>): TService;
    protected abstract getPolicy(): BasePolicy<Entity<TService>>;
    protected abstract readonly resource: new (
        result: Result<TService>,
        context: ResourceContext,
    ) => BaseResource<Result<TService>>;

    protected async authorize(
        c: Context<AppEnv>,
        action: ResourceAction,
        entity?: Entity<TService>,
    ) {
        const user = this.user(c);
        if (!user || !(await this.getPolicy()[action](user, entity))) {
            throw new AuthorizationException(action);
        }
    }

    protected toResource(entity: Result<TService>, context: ResourceContext) {
        return new this.resource(entity, context).toJSON();
    }

    index = async (c: Context<AppEnv>) => {
        await this.authorize(c, 'index');
        const query = (c.get('valid_query') ?? c.req.query()) as Parameters<TService['index']>[0];
        const { data, meta } = await this.getService(c).index(query);
        const context = this.resourceContext(c);
        return c.json({ data: data.map((entity) => this.toResource(entity, context)), meta });
    };

    show = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.findOrFail(this.id(c));
        await this.authorize(c, 'show', entity);
        const result = await service.details(entity);
        return c.json(this.toResource(result, this.resourceContext(c)));
    };

    store = async (c: Context<AppEnv>) => {
        await this.authorize(c, 'store');
        const result = await this.getService(c).store(this.validated(c));
        return c.json(this.toResource(result, this.resourceContext(c)), 201);
    };

    update = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.findOrFail(this.id(c));
        await this.authorize(c, 'update', entity);
        const result = await this.updateEntity(c, service, entity);
        return c.json(this.toResource(result, this.resourceContext(c)));
    };

    protected updateEntity(
        c: Context<AppEnv>,
        service: TService,
        entity: Entity<TService>,
    ): Promise<Result<TService>> {
        return service.update(entity, this.validated(c));
    }

    delete = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const entity = await service.findOrFail(this.id(c));
        await this.authorize(c, 'delete', entity);
        await service.delete(entity);
        return c.body(null, 204);
    };
}
