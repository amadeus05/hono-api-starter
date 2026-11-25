import { Hono } from 'hono';
import { AppEnv } from '../env';
import { BaseCrudController } from './BaseCrudController';

export type ResourceAction = 'index' | 'show' | 'store' | 'update' | 'delete';

export function registerApiResource(
    app: Hono<AppEnv>,
    path: string,
    controller: BaseCrudController<any>,
    options: {
        all?: any[];
        index?: any[];
        store?: any[];
        update?: any[];
        delete?: any[];
        only?: ResourceAction[];
        except?: ResourceAction[];
    } = {},
) {
    const sub = new Hono<AppEnv>();
    if (options.all) sub.use('*', ...options.all);

    const isEnabled = (action: ResourceAction) => {
        if (options.only && !options.only.includes(action)) return false;
        if (options.except && options.except.includes(action)) return false;
        return true;
    };

    if (isEnabled('index')) {
        if (options.index?.length) {
            (sub.get as any)('/', ...options.index, controller.index);
        } else {
            sub.get('/', controller.index);
        }
    }

    if (isEnabled('store')) {
        if (options.store?.length) {
            (sub.post as any)('/', ...options.store, controller.store);
        } else {
            sub.post('/', controller.store);
        }
    }

    if (isEnabled('show')) {
        sub.get('/:id', controller.show);
    }

    if (isEnabled('update')) {
        if (options.update?.length) {
            (sub.patch as any)('/:id', ...options.update, controller.update);
            (sub.put as any)('/:id', ...options.update, controller.update);
        } else {
            sub.patch('/:id', controller.update);
            sub.put('/:id', controller.update);
        }
    }

    if (isEnabled('delete')) {
        if (options.delete?.length) {
            (sub.delete as any)('/:id', ...options.delete, controller.delete);
        } else {
            sub.delete('/:id', controller.delete);
        }
    }

    app.route(path, sub);
}
