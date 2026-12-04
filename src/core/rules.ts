import { z, ZodTypeAny } from 'zod';
import { eq, ne, and } from 'drizzle-orm';
import type { AnySqliteDatabase } from './BaseCrudService';
import type { ErrorParams } from './AppException';

import { AsyncLocalStorage } from 'node:async_hooks';

export interface DatabaseContextState {
    db?: AnySqliteDatabase;
    currentId?: number;
}

// Контекст БД с изоляцией асинхронных вызовов через AsyncLocalStorage (защита от race condition при параллельных запросах)
class DatabaseContextScope {
    private storage = new AsyncLocalStorage<DatabaseContextState>();

    getStore(): DatabaseContextState | undefined {
        return this.storage.getStore();
    }

    async run<R>(store: DatabaseContextState, fn: () => Promise<R>): Promise<R> {
        return this.storage.run(store, fn);
    }
}

export const databaseContext = new DatabaseContextScope();

export interface RuleOptions {
    message?: string;
    code?: string;
    params?: ErrorParams;
}

export interface UniqueOptions extends RuleOptions {
    ignoreId?: number | string | ((ctx: { currentId?: number }) => number | undefined);
}

/**
 * Laravel-подобные правила валидации для Zod: Rule.exists() и Rule.unique()
 */
export class Rule {
    /**
     * Проверяет, что запись существует в указанной таблице
     *
     * @example
     * ownerId: Rule.exists(users, 'id', { message: 'Пользователь не найден' }).optional()
     */
    static exists(table: any, columnProp: string = 'id', options?: RuleOptions) {
        return z.any().refine(
            async (val) => {
                if (val === undefined || val === null || val === '') return true;

                const store = databaseContext.getStore();
                if (!store?.db) {
                    // Если контекст БД не передан (например, в юнит-тесте схем без БД), пропускаем
                    return true;
                }

                const column = table[columnProp];
                if (!column) {
                    throw new Error(`[Rule.exists] Column "${columnProp}" not found in table`);
                }

                const [found] = await store.db
                    .select({ id: column })
                    .from(table)
                    .where(eq(column, val))
                    .limit(1);

                return Boolean(found);
            },
            {
                message: options?.message ?? 'Выбранное значение не существует',
                params: {
                    errorCode: options?.code ?? 'VALUE_NOT_FOUND',
                    errorParams: options?.params,
                },
            },
        );
    }

    /**
     * Проверяет, что значение уникально в таблице (с поддержкой игнорирования текущего ID при обновлении)
     *
     * @example
     * slug: Rule.unique(tenants, 'slug', { message: 'Такой slug уже занят' }).optional()
     */
    static unique(table: any, columnProp: string, options?: UniqueOptions) {
        return z.any().refine(
            async (val) => {
                if (val === undefined || val === null || val === '') return true;

                const store = databaseContext.getStore();
                if (!store?.db) return true;

                const column = table[columnProp];
                if (!column) {
                    throw new Error(`[Rule.unique] Column "${columnProp}" not found in table`);
                }

                // Вычисляем ignoreId (если это update-запрос текущей записи)
                let ignoreVal: number | undefined;
                if (typeof options?.ignoreId === 'function') {
                    ignoreVal = options.ignoreId(store);
                } else if (options?.ignoreId !== undefined) {
                    ignoreVal = Number(options.ignoreId);
                } else if (store.currentId) {
                    ignoreVal = store.currentId;
                }

                const conditions = [eq(column, val)];
                if (ignoreVal !== undefined && !isNaN(ignoreVal) && 'id' in table) {
                    conditions.push(ne((table as any).id, ignoreVal));
                }

                const [existing] = await store.db
                    .select({ id: column })
                    .from(table)
                    .where(and(...conditions))
                    .limit(1);

                return !existing;
            },
            {
                message: options?.message ?? 'Такое значение уже занято',
                params: {
                    errorCode: options?.code ?? 'VALUE_NOT_UNIQUE',
                    errorParams: options?.params,
                },
            },
        );
    }
}
