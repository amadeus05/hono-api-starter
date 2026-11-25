import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { AppException } from './AppException';

export abstract class BaseController {
    protected container(c: Context<AppEnv>) {
        return c.get('container');
    }
    protected user(c: Context<AppEnv>) {
        return c.get('user');
    }
    protected userId(c: Context<AppEnv>) {
        return this.user(c).id;
    }
    protected resourceContext(c: Context<AppEnv>) {
        return { user: this.user(c), query: c.req.query() };
    }

    protected id(c: Context<AppEnv>) {
        const id = Number(c.req.param('id'));
        if (!Number.isSafeInteger(id) || id <= 0) {
            throw new AppException('Resource not found', 404, undefined, {
                code: 'RESOURCE_NOT_FOUND',
            });
        }
        return id;
    }

    protected validated<T>(c: Context<AppEnv>, target: 'json' | 'form' = 'json'): T {
        const data = c.get(`valid_${target}`);
        if (data === undefined) throw new Error('Route requires validation');
        return data as T;
    }
}
