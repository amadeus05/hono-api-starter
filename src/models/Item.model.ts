import type { PaginatedQuery } from '../api/crud';

export const itemStatuses = ['draft', 'active', 'archived'] as const;
export type ItemStatus = (typeof itemStatuses)[number];
export const statusLabels: Record<ItemStatus, string> = {
    draft: 'Черновик',
    active: 'Активна',
    archived: 'В архиве',
};

export const categories = ['Контент', 'Продукт', 'Дизайн', 'Команда'] as const;
export type ItemCategory = (typeof categories)[number];

export interface Item {
    id: number;
    title: string;
    description: string;
    category: ItemCategory;
    status: ItemStatus;
    updatedAt: string;
}

export type ItemStore = Pick<Item, 'title' | 'description' | 'category' | 'status'>;
export type ItemUpdate = Partial<ItemStore>;
export type ItemForm = Omit<ItemStore, 'category'> & { category: ItemCategory | '' };
export type ItemQuery = PaginatedQuery & {
    search?: string;
    status?: ItemStatus;
    sort?: 'recent' | 'title';
};
