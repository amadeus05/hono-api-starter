export interface PaginationMeta {
    total: number;
    page: number;
    perPage: number;
    lastPage: number;
}

export interface Paginator<T> {
    data: T[];
    meta: PaginationMeta;
}
