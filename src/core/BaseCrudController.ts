import type { Context } from 'hono';
import type { AppEnv } from '../env';
import type { BaseCrudService } from './BaseCrudService';
import type { BasePolicy } from './BasePolicy';
import type { ResourceAction } from './resource';
import { AuthorizationException } from './AuthorizationException';
import { BaseController } from './BaseController';

export abstract class BaseCrudController<
    TService extends BaseCrudService<any>,
> extends BaseController {
    abstract getService(c: Context<AppEnv>): TService;
    protected abstract getPolicy(): BasePolicy;

    protected async authorize(c: Context<AppEnv>, action: ResourceAction, entity?: unknown) {
        const user = this.user(c);
        if (!user || !(await this.getPolicy()[action](user, entity))) {
            throw new AuthorizationException(action);
        }
    }

    abstract index(c: Context<AppEnv>): Promise<Response>;
    abstract show(c: Context<AppEnv>): Promise<Response>;
    abstract store(c: Context<AppEnv>): Promise<Response>;
    abstract update(c: Context<AppEnv>): Promise<Response>;
    abstract delete(c: Context<AppEnv>): Promise<Response>;
}
