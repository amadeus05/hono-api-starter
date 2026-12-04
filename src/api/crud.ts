import type { createHttpClient } from './http';
import type { Paginator } from './pagination';

export type ResourceId = number | string;
export type Query = Record<string, string | number | boolean | null | undefined>;
export type PaginatedQuery = { page: number; perPage: number };
type RequestOptions = { signal?: AbortSignal };

export interface CrudApi<T, TStore, TUpdate, TQuery extends object = Query> {
    index(query?: TQuery, options?: RequestOptions): Promise<Paginator<T>>;
    show(id: ResourceId, options?: RequestOptions): Promise<T>;
    store(data: TStore, options?: RequestOptions): Promise<T>;
    update(id: ResourceId, data: TUpdate, options?: RequestOptions): Promise<T>;
    delete(id: ResourceId, options?: RequestOptions): Promise<void>;
}

export function buildQuery(params: object = {}): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value === '' || value === null || value === undefined) continue;
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            query.set(key, String(value));
        } else {
            throw new TypeError('Неподдерживаемое значение фильтра ' + key + '.');
        }
    }
    return query.size ? '?' + query.toString() : '';
}

export function createCrudApi<T, TStore, TUpdate, TQuery extends object = Query>(
    client: ReturnType<typeof createHttpClient>,
    endpoint: string,
): CrudApi<T, TStore, TUpdate, TQuery> {
    const collection = endpoint.replace(/\/+$/, '');
    const item = (id: ResourceId) => collection + '/' + encodeURIComponent(String(id));
    return {
        index: (query, options) => client.json(collection + buildQuery(query), options),
        show: (id, options) => client.json(item(id), options),
        store: (json, options) => client.json(collection, { ...options, method: 'POST', json }),
        update: (id, json, options) => client.json(item(id), { ...options, method: 'PATCH', json }),
        delete: (id, options) => client.empty(item(id), { ...options, method: 'DELETE' }),
    };
}
