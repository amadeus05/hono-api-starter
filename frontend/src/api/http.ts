import { ApiError as TransportError, uploadFile } from '../../../web/client.js';

export type ErrorParams = Record<string, string | number | boolean | null>;
export type ErrorText = { code?: string; params?: ErrorParams; message?: string };
export type FieldIssue = ErrorText & { code: string };
export type UploadProgress = (loaded: number, sent: boolean) => void;

function record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

function params(value: unknown): ErrorParams {
    const entries = Object.entries(record(value)).filter(
        (entry): entry is [string, ErrorParams[string]] =>
            entry[1] === null || ['string', 'number', 'boolean'].includes(typeof entry[1]),
    );
    return Object.fromEntries(entries);
}

function strings(value: unknown): Record<string, string[]> {
    const fields: Record<string, string[]> = Object.create(null);
    for (const [path, entries] of Object.entries(record(value))) {
        if (!Array.isArray(entries)) continue;
        const issues = entries.filter(
            (entry): entry is string => typeof entry === 'string' && Boolean(entry.trim()),
        );
        if (issues.length) fields[path] = issues;
    }
    return fields;
}

function fieldIssues(value: unknown): Record<string, FieldIssue[]> {
    const fields: Record<string, FieldIssue[]> = Object.create(null);
    for (const [path, entries] of Object.entries(record(value))) {
        if (!Array.isArray(entries)) continue;
        const issues = entries.flatMap((raw: unknown) => {
            const { code, params: input, message } = record(raw);
            return typeof code === 'string'
                ? [
                      {
                          code,
                          params: params(input),
                          message: typeof message === 'string' ? message : undefined,
                      },
                  ]
                : [];
        });
        if (issues.length) fields[path] = issues;
    }
    return fields;
}

export class ApiError extends Error {
    readonly code?: string;
    readonly params: ErrorParams;
    readonly fieldErrors: Record<string, FieldIssue[]>;
    readonly errors: Record<string, string[]>;

    constructor(
        public readonly status: number,
        payload: unknown = null,
    ) {
        const data = record(payload);
        super(typeof data.message === 'string' ? data.message : '');
        this.name = 'ApiError';
        this.code =
            typeof data.code === 'string' ? data.code : status === 0 ? 'NETWORK_ERROR' : undefined;
        this.params = params(data.params);
        this.fieldErrors = fieldIssues(data.fieldErrors);
        this.errors = strings(data.errors);
    }
}

export function asApiError(failure: unknown) {
    if (failure instanceof ApiError) return failure;
    if (failure instanceof TransportError) return new ApiError(failure.status, failure.data);
}

interface ClientOptions {
    baseUrl: string;
    getToken?: () => string | null;
    onUnauthorized?: (token: string) => void;
}

type JsonOptions = Omit<RequestInit, 'body'> & { json?: unknown };

export function createHttpClient({ baseUrl, getToken, onUnauthorized }: ClientOptions) {
    const root = new URL(baseUrl.replace(/\/+$/, '') + '/', window.location.origin);

    function resolve(path: string) {
        const target = new URL(path.replace(/^\//, ''), root);
        if (target.origin !== root.origin || !target.pathname.startsWith(root.pathname)) {
            throw new Error('Путь запроса выходит за пределы API.');
        }
        return target;
    }

    function handleUnauthorized(status: number, token?: string | null) {
        if (status === 401 && token && getToken?.() === token) onUnauthorized?.(token);
    }

    async function request(path: string, { json, ...init }: JsonOptions = {}) {
        const target = resolve(path);

        const token = getToken?.();
        const headers = new Headers(init.headers);
        headers.set('Accept', 'application/json');
        if (json !== undefined) headers.set('Content-Type', 'application/json');
        if (token) headers.set('Authorization', 'Bearer ' + token);

        let response: Response;
        try {
            response = await fetch(target, {
                ...init,
                headers,
                body: json === undefined ? undefined : JSON.stringify(json),
            });
        } catch (error) {
            if (init.signal?.aborted) throw error;
            throw new ApiError(0);
        }

        if (response.ok) return response;
        handleUnauthorized(response.status, token);

        throw new ApiError(response.status, await response.json().catch(() => null));
    }

    return {
        async json<T>(path: string, options?: JsonOptions): Promise<T> {
            const response = await request(path, options);
            return response.json();
        },
        async empty(path: string, options?: JsonOptions): Promise<void> {
            await request(path, options);
        },
        async upload<T>(
            path: string,
            file: File,
            onProgress: UploadProgress,
            signal: AbortSignal,
        ): Promise<T> {
            const target = resolve(path);
            const token = getToken?.();
            try {
                return await uploadFile(target.href, token, file, onProgress, signal);
            } catch (failure) {
                const error = asApiError(failure);
                if (error) {
                    handleUnauthorized(error.status, token);
                    throw error;
                }
                throw failure;
            }
        },
    };
}
