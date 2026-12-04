import type { PaginatedQuery } from '../api/crud';

export const stages = {
    inbox: 'Входящие',
    writing: 'Сценарий',
    ready: 'Готово к анимации',
    producing: 'В производстве',
    published: 'Опубликовано',
} as const;
export type IdeaStatus = keyof typeof stages;
export const stageOptions = (Object.keys(stages) as IdeaStatus[]).map((value) => ({
    value,
    label: stages[value],
}));

export const sortOptions = [
    { value: 'updatedAt', label: 'По обновлению' },
    { value: 'createdAt', label: 'По созданию' },
    { value: 'workingTitle', label: 'По названию' },
] as const;
export type IdeaSort = (typeof sortOptions)[number]['value'];

export type Scope = 'idea' | 'attachment';
export type Tag = { id: number; name: string; color: string };
export const fieldKinds = ['text', 'number', 'date', 'boolean', 'select', 'link'] as const;
export type Field = {
    id: number;
    name: string;
    kind: (typeof fieldKinds)[number];
    options: string[];
};

export interface Idea {
    id: number;
    workingTitle: string;
    premise: string;
    notes: string;
    status: IdeaStatus;
    createdAt: string;
    updatedAt: string;
    tags: Tag[];
}

export type IdeaStore = Pick<Idea, 'workingTitle' | 'premise' | 'status'>;
export type IdeaUpdate = Partial<IdeaStore>;
export type MetadataQuery = {
    tagId?: number;
    tagScope?: Scope;
    fieldId?: number;
    fieldScope?: Scope;
    fieldValue?: string;
    fieldMin?: string;
    fieldMax?: string;
};
export type IdeaQuery = PaginatedQuery &
    MetadataQuery & {
        search?: string;
        status?: IdeaStatus;
        sort_by: IdeaSort;
        sort_direction: 'asc' | 'desc';
    };
