export type FieldIssue = { code: string } & Record<string, unknown>;

export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        public readonly fieldErrors: Record<string, FieldIssue[]> = {},
        public readonly code?: string,
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

interface ClientOptions {
    baseUrl: string;
    getToken?: () => string | null;
    onUnauthorized?: (token: string) => void;
}

type JsonOptions = Omit<RequestInit, 'body'> & { json?: unknown };

export function createHttpClient({ baseUrl, getToken, onUnauthorized }: ClientOptions) {
    const root = new URL(baseUrl.replace(/\/+$/, '') + '/', window.location.origin);

    async function request(path: string, { json, ...init }: JsonOptions = {}) {
        const target = new URL(path.replace(/^\//, ''), root);
        if (target.origin !== root.origin || !target.pathname.startsWith(root.pathname)) {
            throw new Error('Путь запроса выходит за пределы API.');
        }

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
            throw new ApiError(0, 'Нет соединения с сервером.');
        }

        if (response.ok) return response;
        if (response.status === 401 && token && getToken?.() === token) onUnauthorized?.(token);

        const payload = await response.json().catch(() => null);
        const message =
            typeof payload?.message === 'string'
                ? payload.message
                : 'Ошибка сервера (' + response.status + ').';
        const fields: Record<string, FieldIssue[]> = Object.create(null);
        if (payload?.fieldErrors && typeof payload.fieldErrors === 'object') {
            for (const [name, entries] of Object.entries(payload.fieldErrors)) {
                if (!Array.isArray(entries)) continue;
                const valid = entries.filter(
                    (entry): entry is FieldIssue =>
                        entry !== null &&
                        typeof entry === 'object' &&
                        typeof entry.code === 'string',
                );
                if (valid.length) fields[name] = valid;
            }
        }
        const code = typeof payload?.code === 'string' ? payload.code : undefined;
        throw new ApiError(response.status, message, fields, code);
    }

    return {
        async json<T>(path: string, options?: JsonOptions): Promise<T> {
            const response = await request(path, options);
            return response.json();
        },
        async empty(path: string, options?: JsonOptions): Promise<void> {
            await request(path, options);
        },
    };
}
