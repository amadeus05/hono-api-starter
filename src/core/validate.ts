import { MiddlewareHandler } from 'hono';
import { ZodType, ZodTypeDef, ZodError, type ZodIssue } from 'zod';
import { AppEnv } from '../env';
import type { ErrorDetail } from './AppException';

export type ValidationTarget = 'json' | 'query' | 'param' | 'form';

/**
 * Преобразует ошибки Zod в привычный для Laravel формат:
 * {
 *   field_name: ["Сообщение 1", "Сообщение 2"]
 * }
 */
export function formatZodErrors(error: ZodError): Record<string, string[]> {
    const errors: Record<string, string[]> = Object.create(null);

    for (const issue of error.issues) {
        const path = issue.path.join('.') || 'root';
        if (!errors[path]) {
            errors[path] = [];
        }
        errors[path].push(issue.message);
    }

    return errors;
}

function describeIssue(issue: ZodIssue): ErrorDetail {
    switch (issue.code) {
        case 'too_small':
            return {
                code: issue.type === 'string' ? 'TOO_SHORT' : 'TOO_SMALL',
                params: {
                    min: Number(issue.minimum),
                    inclusive: issue.inclusive,
                    exact: issue.exact ?? false,
                    ...(issue.type === 'string' ? {} : { kind: issue.type }),
                },
            };
        case 'too_big':
            return {
                code: issue.type === 'string' ? 'TOO_LONG' : 'TOO_BIG',
                params: {
                    max: Number(issue.maximum),
                    inclusive: issue.inclusive,
                    exact: issue.exact ?? false,
                    ...(issue.type === 'string' ? {} : { kind: issue.type }),
                },
            };
        case 'invalid_type':
            return issue.received === 'undefined'
                ? { code: 'REQUIRED' }
                : { code: 'INVALID_TYPE', params: { expected: issue.expected } };
        case 'invalid_string':
            if (issue.validation === 'email') return { code: 'INVALID_EMAIL' };
            if (issue.validation === 'url') return { code: 'INVALID_URL' };
            return { code: 'INVALID_STRING' };
        case 'custom': {
            const code = issue.params?.errorCode;
            return typeof code === 'string'
                ? { code, params: issue.params?.errorParams }
                : { code: 'CUSTOM' };
        }
        default:
            return { code: issue.code.toUpperCase() };
    }
}

function formatFieldErrors(error: ZodError): Record<string, ErrorDetail[]> {
    const fields: Record<string, ErrorDetail[]> = Object.create(null);
    for (const issue of error.issues) {
        const path = issue.path.join('.') || 'root';
        (fields[path] ??= []).push(describeIssue(issue));
    }
    return fields;
}

import { databaseContext } from './rules';

/**
 * Zod-мидлвар валидации с ответом 422 в формате Laravel.
 * При успешной валидации очищенные данные доступны через:
 * `c.get('valid_json')`, `c.get('valid_query')` или `c.get('valid_param')`
 */
export function validate<T = any>(
    schema: ZodType<T, ZodTypeDef, any>,
    target: ValidationTarget = 'json',
): MiddlewareHandler<AppEnv> {
    return async (c, next) => {
        let data: unknown;

        try {
            if (target === 'json') {
                const body = await c.req.text();
                data = body.trim() ? JSON.parse(body) : {};
            } else if (target === 'form') {
                data = await c.req.formData();
            } else if (target === 'query') {
                data = c.req.query();
            } else if (target === 'param') {
                data = c.req.param();
            }
        } catch {
            return c.json(
                {
                    code: 'VALIDATION_FAILED',
                    message: 'The given data was invalid.',
                    errors: { body: ['Malformed request payload'] },
                    fieldErrors: { body: [{ code: 'MALFORMED_PAYLOAD' }] },
                },
                422,
            );
        }

        // Получаем инстанс базы из сервис-контейнера текущего запроса
        const container = c.get('container');
        const db = container?.db;
        const currentId = Number(c.req.param('id')) || undefined;

        // Выполняем асинхронную валидацию (с поддержкой Rule.exists и Rule.unique)
        const result = await databaseContext.run({ db, currentId }, async () => {
            return await schema.safeParseAsync(data);
        });

        if (!result.success) {
            return c.json(
                {
                    code: 'VALIDATION_FAILED',
                    message: 'The given data was invalid.',
                    errors: formatZodErrors(result.error),
                    fieldErrors: formatFieldErrors(result.error),
                },
                422,
            );
        }

        // Сохраняем проверенные и приведенные к типам данные в контекст Hono
        c.set(`valid_${target}` as any, result.data);

        await next();
    };
}
