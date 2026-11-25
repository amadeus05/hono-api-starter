// src/core/AuthorizationException.ts

/**
 * Выбрасывается когда политика запрещает действие.
 * Перехватывается глобальным обработчиком ошибок и возвращает 403.
 */
export class AuthorizationException extends Error {
    public readonly status = 403;

    constructor(action?: string) {
        super(action ? `Forbidden: action "${action}" is not allowed` : 'Forbidden');
        this.name = 'AuthorizationException';
    }
}
