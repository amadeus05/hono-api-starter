/**
 * Базовый класс для контролируемых бизнес-ошибок приложения (Domain / Application Exception).
 * Позволяет явно указывать HTTP-статус (400, 404, 422 и т.д.) вместо непредвиденных 500 ошибок.
 */
export type ErrorParams = Record<string, string | number | boolean | null>;

export interface ErrorDetail {
    code: string;
    params?: ErrorParams;
}

export class AppException extends Error {
    constructor(
        message: string,
        public readonly status: number = 400,
        public readonly errors?: Record<string, string[]>,
        public readonly detail?: ErrorDetail,
    ) {
        super(message);
        this.name = 'AppException';
    }

    static badRequest(message: string): AppException {
        return new AppException(message, 400);
    }

    static notFound(message: string = 'Resource not found'): AppException {
        return new AppException(message, 404);
    }

    static resourceNotFound(): AppException {
        return new AppException('Resource not found', 404, undefined, {
            code: 'RESOURCE_NOT_FOUND',
        });
    }

    static unprocessable(message: string, errors?: Record<string, string[]>): AppException {
        return new AppException(message, 422, errors);
    }
}
