import { sql, eq, and, desc, asc, gte, lte, isNull, getTableColumns, SQL } from 'drizzle-orm';
import {
    SQLiteTable,
    SQLiteColumn,
    BaseSQLiteDatabase,
    type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import { AppException } from './AppException';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';

export type AnySqliteDatabase = BaseSQLiteDatabase<any, any, any> & Pick<LibSQLDatabase, 'batch'>;

export type TableWithId = SQLiteTable & {
    id: AnySQLiteColumn<{ data: number; notNull: true }>;
};

export type PaginatedResult<T> = {
    data: T[];
    meta: {
        total: number;
        page: number;
        perPage: number;
        lastPage: number;
    };
};

export abstract class BaseCrudService<
    TTable extends TableWithId,
    TSelect extends { id: number } = TTable['$inferSelect'] & { id: number },
    TInsert = TTable['$inferInsert'],
    TResult = TSelect,
> {
    /**
     * Хук для обогащения записей связями и агрегатами без N+1 (eager loading).
     * По умолчанию возвращает данные как есть.
     * Переопределяется в дочерних сервисах.
     */
    protected async loadDetails(items: TSelect[]): Promise<TResult[]> {
        return items as unknown as TResult[];
    }
    /**
     * Имя колонки для дефолтной фильтрации по датам (обычно createdAt или created_at)
     */
    protected dateColumnName: string = 'createdAt';

    constructor(
        protected readonly db: AnySqliteDatabase,
        protected readonly table: TTable,
    ) {}

    protected scope(): SQL | undefined {
        return undefined;
    }

    private visibleScope() {
        const { deletedAt } = getTableColumns(this.table);
        return and(this.scope(), deletedAt ? isNull(deletedAt) : undefined);
    }

    protected whereForId(id: number) {
        return and(eq(this.table.id, id), this.visibleScope());
    }

    /**
     * Базовые фильтры из коробки: диапазон дат (?from_date=... & ?to_date=...)
     */
    protected buildDefaultFilters(params: Record<string, any>): SQL[] {
        const filters: SQL[] = [];

        // Проверяем наличие колонки дат в таблице (createdAt или created_at)
        const dateCol =
            (this.table as any)[this.dateColumnName] ?? (this.table as any)['created_at'];

        if (dateCol) {
            // ?from_date=2026-01-01 или unix timestamp
            const fromDate = params.from_date ?? params.date_from;
            if (fromDate) {
                const parsedFrom = !isNaN(Number(fromDate))
                    ? new Date(Number(fromDate))
                    : new Date(fromDate);
                if (!isNaN(parsedFrom.getTime())) {
                    filters.push(gte(dateCol, parsedFrom));
                }
            }

            // ?to_date=2026-12-31 или unix timestamp
            const toDate = params.to_date ?? params.date_to;
            if (toDate) {
                const parsedTo = !isNaN(Number(toDate))
                    ? new Date(Number(toDate))
                    : new Date(toDate);
                if (!isNaN(parsedTo.getTime())) {
                    filters.push(lte(dateCol, parsedTo));
                }
            }
        }

        return filters;
    }

    /**
     * Хук для кастомных фильтров конкретной сущности (расширяет базовые фильтры)
     */
    protected buildFilters(params: Record<string, any>): SQL[] {
        return [];
    }

    /**
     * Динамическая сортировка: ?sort_by=column&sort_direction=asc|desc
     */
    protected buildOrderBy(params: Record<string, any>): SQL | undefined {
        const sortBy = params.sort_by;
        const sortDirection = params.sort_direction === 'asc' ? asc : desc;

        if (sortBy && typeof sortBy === 'string') {
            const columns = getTableColumns(this.table);
            if (Object.prototype.hasOwnProperty.call(columns, sortBy)) {
                const column = columns[sortBy] as SQLiteColumn;
                return sortDirection(column);
            }
        }

        // По умолчанию сортируем по id desc
        return desc(this.table.id);
    }

    async index(params: {
        page?: number;
        perPage?: number;
        [key: string]: any;
    }): Promise<PaginatedResult<TResult>> {
        const requestedPage = Number(params.page);
        const requestedPageSize = Number(params.perPage);
        const page =
            Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000
                ? requestedPage
                : 1;
        const perPage =
            Number.isSafeInteger(requestedPageSize) && requestedPageSize > 0
                ? Math.min(requestedPageSize, 100)
                : 15;
        const offset = (page - 1) * perPage;

        // Собираем дефолтные (диапазоны дат) и кастомные условия фильтрации
        const defaultFilters = this.buildDefaultFilters(params);
        const customFilters = this.buildFilters(params);
        const allFilters = [...defaultFilters, ...customFilters];

        const whereClause = and(this.visibleScope(), ...allFilters);
        const orderByClause = this.buildOrderBy(params);

        // 1. Считаем общее кол-во записей с учётом фильтров
        const countQuery = this.db.select({ count: sql<number>`count(*)` }).from(this.table);

        if (whereClause) {
            countQuery.where(whereClause);
        }

        const [{ count }] = await countQuery;
        const total = Number(count ?? 0);

        // 2. Получаем страницу данных с фильтрами и сортировкой
        const dataQuery = this.db.select().from(this.table).limit(perPage).offset(offset);

        if (whereClause) {
            dataQuery.where(whereClause);
        }
        if (orderByClause) {
            dataQuery.orderBy(orderByClause);
        }

        const data = (await dataQuery) as TSelect[];
        const enrichedData = await this.loadDetails(data);

        return {
            data: enrichedData,
            meta: {
                total,
                page,
                perPage,
                lastPage: Math.ceil(total / perPage),
            },
        };
    }

    async findOrFail(id: number): Promise<TSelect> {
        const [item] = await this.db.select().from(this.table).where(this.whereForId(id));
        if (!item) throw AppException.resourceNotFound();
        return item as TSelect;
    }

    async details(entity: TSelect): Promise<TResult> {
        const [enriched] = await this.loadDetails([entity]);
        return enriched;
    }

    async show(id: number): Promise<TResult> {
        return this.details(await this.findOrFail(id));
    }

    async store(dto: TInsert): Promise<TResult> {
        const [created] = await this.db
            .insert(this.table)
            .values(dto as any)
            .returning({ id: this.table.id });

        return this.show(created.id);
    }

    async update(entity: TSelect, dto: Partial<TInsert>): Promise<TResult> {
        if (Object.values(dto).every((value) => value === undefined)) return this.show(entity.id);

        const [updated] = await this.db
            .update(this.table)
            .set(dto as any)
            .where(this.whereForId(entity.id))
            .returning({ id: this.table.id });
        if (!updated) throw AppException.resourceNotFound();
        return this.show(updated.id);
    }

    async delete(entity: TSelect): Promise<void> {
        const [deleted] = await this.db
            .delete(this.table)
            .where(this.whereForId(entity.id))
            .returning({ id: this.table.id });
        if (!deleted) throw AppException.resourceNotFound();
    }
}
