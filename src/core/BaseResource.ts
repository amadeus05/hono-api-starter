// src/core/BaseResource.ts

/**
 * Базовый класс трансформера ответа API.
 *
 * Принимает сырые данные из БД и форматирует их в нужный вид для JSON:
 * - выбирает нужные поля (скрывает пароли, служебные поля)
 * - добавляет вычисляемые поля (fullName, isAdmin, isActive и т.д.)
 * - вкладывает связанные сущности (roles, events, subscription)
 *
 * @example
 * // Одна запись
 * return c.json(new UserResource(user).toJSON());
 *
 * // Коллекция
 * return c.json({ data: UserResource.collection(users), meta });
 */
export interface ResourceContext {
    user?: any;
    [key: string]: any;
}

export abstract class BaseResource<TRaw, TOutput = Record<string, any>> {
    constructor(
        protected readonly raw: TRaw,
        protected readonly ctx?: ResourceContext,
    ) {}

    /**
     * Возвращает трансформированный объект.
     * Определяй в каждом наследнике.
     */
    abstract toJSON(): TOutput;

    /**
     * Текущий авторизованный пользователь (если передан в контексте)
     */
    protected get currentUser(): any {
        return this.ctx?.user ?? null;
    }

    /**
     * Включает значение только если условие истинно.
     * Если передана функция — она выполняется лениво.
     */
    protected when<T>(
        condition: boolean | undefined | null,
        valueOrFn: T | (() => T),
    ): T | undefined {
        if (!condition) return undefined;
        return typeof valueOrFn === 'function' ? (valueOrFn as Function)() : valueOrFn;
    }

    /**
     * Подмешивает группу полей в JSON только если условие истинно (аналог Laravel mergeWhen).
     * Если condition ложно — возвращает пустой объект {} и в JSON ничего лишнего не попадает.
     */
    protected mergeWhen<T extends Record<string, any>>(
        condition: boolean | undefined | null,
        valueOrFn: T | (() => T),
    ): Partial<T> {
        if (!condition) return {};
        return typeof valueOrFn === 'function' ? (valueOrFn as Function)() : valueOrFn;
    }

    /**
     * Предотвращает N+1 и скрывает незагруженные связи (аналог Laravel $this->whenLoaded):
     * - если relation === undefined (связь не подгружалась) -> возвращает undefined (поле исключается из JSON)
     * - если relation === null (связи нет) -> возвращает null
     * - если relation загружена -> вызывает переданную функцию-трансформер
     *
     * @example Одиночная связь:
     * owner: this.whenLoaded(t.owner, (owner) => new UserResource(owner, this.ctx).toJSON())
     *
     * @example Коллекция:
     * members: this.whenLoaded(t.members, (list) => UserResource.collection(list, this.ctx))
     */
    protected whenLoaded<TRelation, TResult>(
        relation: TRelation | null | undefined,
        transform: (rel: TRelation) => TResult,
    ): TResult | null | undefined {
        if (relation === undefined) {
            return undefined;
        }
        if (relation === null) {
            return null;
        }
        return transform(relation);
    }

    /**
     * Трансформирует массив сущностей через данный Resource-класс с поддержкой передачи контекста.
     *
     * @example
     * UserResource.collection(users, { user: currentUser })
     */
    static collection<TResource extends BaseResource<any>>(
        this: new (item: any, ctx?: ResourceContext) => TResource,
        items: any[],
        ctx?: ResourceContext,
    ): any[] {
        return items.map((item) => new this(item, ctx).toJSON());
    }

    /**
     * Хелпер: форматирует дату в ISO-строку или null.
     */
    protected formatDate(date: Date | number | null | undefined): string | null {
        if (!date) return null;
        const d = date instanceof Date ? date : new Date(date);
        return isNaN(d.getTime()) ? null : d.toISOString();
    }

    /**
     * Хелпер: обрезает поля из объекта (аналог array_except).
     */
    protected except<T extends object>(obj: T, keys: (keyof T)[]): Partial<T> {
        const result = { ...obj };
        for (const key of keys) delete result[key];
        return result;
    }

    /**
     * Хелпер: берёт только нужные поля из объекта (аналог array_only).
     */
    protected only<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
        return keys.reduce(
            (acc, key) => {
                acc[key] = obj[key];
                return acc;
            },
            {} as Pick<T, K>,
        );
    }
}
