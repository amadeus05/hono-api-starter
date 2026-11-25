// src/core/loaders/DetailLoader.ts

/**
 * Интерфейс лоадера для пакетной подгрузки связей и агрегатов (без N+1)
 */
export interface DetailLoader<TItem> {
    load(items: TItem[]): Promise<void>;
}

/**
 * Запуск пайплайна лоадеров.
 * Все независимые лоадеры выполняются параллельно через Promise.all!
 */
export async function runLoaders<TItem>(
    items: TItem[],
    loaders: DetailLoader<TItem>[],
): Promise<TItem[]> {
    if (items.length === 0 || loaders.length === 0) {
        return items;
    }

    await Promise.all(loaders.map((loader) => loader.load(items)));
    return items;
}
