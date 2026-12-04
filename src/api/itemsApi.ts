import { createCrudApi, type CrudApi } from './crud';
import { ApiError, createHttpClient } from './http';
import type { Item, ItemCategory, ItemQuery, ItemStatus, ItemStore, ItemUpdate } from '../models/Item.model';

const storageKey = 'forma-starter.items.v1';
const seed: [string, ItemCategory, ItemStatus, string][] = [
    ['Обзор нового продукта', 'Продукт', 'active', 'Собрать основные возможности и подготовить обзор для команды.'],
    ['План публикаций на месяц', 'Контент', 'draft', 'Добавить темы, форматы и ответственных за публикации.'],
    ['Обновление библиотеки компонентов', 'Дизайн', 'active', 'Проверить общие компоненты, размеры и состояния.'],
    ['Онбординг для новых участников', 'Команда', 'active', 'Собрать шаги для первого рабочего дня.'],
    ['Концепция главной страницы', 'Дизайн', 'draft', 'Сравнить варианты структуры и выбрать направление.'],
    ['Отчёт по обратной связи', 'Продукт', 'archived', 'Сохранить результаты интервью и заметки.'],
    ['Шаблон еженедельного дайджеста', 'Контент', 'active', 'Подготовить структуру первого выпуска.'],
    ['Руководство по визуальному стилю', 'Дизайн', 'active', 'Описать правила для цвета, типографики и изображений.'],
    ['Заметки с командной встречи', 'Команда', 'archived', 'Собрать принятые решения и следующие шаги.'],
    ['Идеи для серии интервью', 'Контент', 'draft', 'Подготовить список тем и гостей.'],
    ['Обзор первого квартала', 'Продукт', 'active', 'Объединить показатели и выводы по продукту.'],
    ['План дизайн-ревью', 'Дизайн', 'draft', 'Согласовать порядок и критерии проверки.'],
    ['Обновление внутренней базы знаний', 'Команда', 'active', 'Пересмотреть навигацию и актуальность статей.'],
];

function readItems(): Item[] {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
        try {
            const items: unknown = JSON.parse(saved);
            if (Array.isArray(items)) return items as Item[];
        } catch {
            // Keep the demo usable after a corrupted local snapshot.
        }
    }

    const items = seed.map(([title, category, status, description], index) => ({
        id: seed.length - index,
        title, category, status, description,
        updatedAt: new Date(Date.now() - index * 86400000).toISOString(),
    }));
    writeItems(items);
    return items;
}

function writeItems(items: Item[]) {
    localStorage.setItem(storageKey, JSON.stringify(items));
}

function delay(signal?: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }
        const timer = window.setTimeout(() => {
            signal?.removeEventListener('abort', abort);
            resolve();
        }, 320);
        function abort() {
            window.clearTimeout(timer);
            reject(signal?.reason);
        }
        signal?.addEventListener('abort', abort, { once: true });
    });
}

function find(id: number | string, items: Item[]) {
    const item = items.find((entry) => String(entry.id) === String(id));
    if (!item) throw new ApiError(404, 'Запись не найдена.');
    return item;
}

const demoApi: CrudApi<Item, ItemStore, ItemUpdate, ItemQuery> = {
    async index(query, options) {
        await delay(options?.signal);
        const { page = 1, perPage = 6, search = '', status, sort = 'recent' } = query ?? {};
        const term = search.trim().toLocaleLowerCase('ru');
        const filtered = readItems().filter((item) =>
            (!status || item.status === status)
            && [item.title, item.description, item.category].some(
                (value) => value.toLocaleLowerCase('ru').includes(term),
            ),
        );
        filtered.sort((a, b) => sort === 'title'
            ? a.title.localeCompare(b.title, 'ru') || b.id - a.id
            : b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id,
        );
        return {
            data: filtered.slice((page - 1) * perPage, page * perPage),
            meta: { total: filtered.length, page, perPage, lastPage: Math.ceil(filtered.length / perPage) },
        };
    },
    async show(id, options) {
        await delay(options?.signal);
        return find(id, readItems());
    },
    async store(data, options) {
        await delay(options?.signal);
        const items = readItems();
        const id = Math.max(0, ...items.map((item) => item.id)) + 1;
        const item = { ...data, id, updatedAt: new Date().toISOString() };
        writeItems([item, ...items]);
        return item;
    },
    async update(id, data, options) {
        await delay(options?.signal);
        const items = readItems();
        const existing = find(id, items);
        const item = { ...existing, ...data, updatedAt: new Date().toISOString() };
        writeItems(items.map((entry) => entry.id === item.id ? item : entry));
        return item;
    },
    async delete(id, options) {
        await delay(options?.signal);
        const items = readItems();
        const item = find(id, items);
        writeItems(items.filter((entry) => entry.id !== item.id));
    },
};

export const isDemo = import.meta.env.VITE_DATA_SOURCE !== 'http';
export const itemsApi = isDemo
    ? demoApi
    : createCrudApi<Item, ItemStore, ItemUpdate, ItemQuery>(
        createHttpClient({ baseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1' }),
        '/items',
    );
