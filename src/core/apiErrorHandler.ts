import type { ErrorHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../env';
import { AppException } from './AppException';
import { AuthorizationException } from './AuthorizationException';

const statusCodes: Record<number, string> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'RESOURCE_NOT_FOUND',
    409: 'CONFLICT',
    413: 'PAYLOAD_TOO_LARGE',
    415: 'UNSUPPORTED_MEDIA_TYPE',
    422: 'UNPROCESSABLE_ENTITY',
};

const statusCode = (status: number) => statusCodes[status] ?? `HTTP_${status}`;

export const apiErrorHandler: ErrorHandler<AppEnv> = (error, c) => {
    if (error instanceof AuthorizationException) {
        return c.json({ code: 'FORBIDDEN', message: error.message }, 403);
    }

    if (error instanceof AppException) {
        return c.json(
            {
                code: statusCode(error.status),
                message: error.message,
                errors: error.errors,
                ...error.detail,
            },
            error.status as ContentfulStatusCode,
        );
    }

    const status = 'status' in error ? error.status : undefined;
    if (status === 404 || error.message === 'ModelNotFound') {
        return c.json({ code: 'RESOURCE_NOT_FOUND', message: 'Resource not found' }, 404);
    }
    if (typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500) {
        const message =
            error.message || (status === 413 ? 'Request body is too large' : 'Request failed');
        return c.json({ code: statusCode(status), message }, status as ContentfulStatusCode);
    }

    console.error('[API] Unexpected error', error);
    return c.json({ code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' }, 500);
};
