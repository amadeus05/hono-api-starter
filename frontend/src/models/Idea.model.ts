import type { PaginatedQuery } from '../api/crud';

export const stages = {
    inbox: 'Входящие',
    writing: 'Сценарий',
    ready: 'Готово к анимации',
    producing: 'В производстве',
    published: 'Опубликовано',
} as const;
export type IdeaStatus = keyof typeof stages;
export type IdeaStatusCount = { status: IdeaStatus; count: number };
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

export type Scope = 'idea' | 'attachment' | 'script';
export type Tag = { id: number; name: string; color: string };
export type TagDraft = Omit<Tag, 'id'>;
export const fieldKinds = ['text', 'number', 'date', 'boolean', 'select', 'link'] as const;
export type FieldOption = { id: string; label: string };
export type Field = {
    id: number;
    name: string;
    kind: (typeof fieldKinds)[number];
    options: FieldOption[];
};
export type FieldValue = string | number | boolean | null;
export type FieldDefinition = Omit<Field, 'id'>;
type FieldWrite = { definition: FieldDefinition; value: FieldValue };
export type FieldChanges = {
    values: { fieldId: number; value: FieldValue }[];
    newFields: FieldWrite[];
    editedFields: (FieldWrite & { fieldId: number })[];
    deletedFieldIds: number[];
};

export function replaceAssignedTag(tags: Tag[], id: number, updated?: Tag) {
    return tags.flatMap((tag) => (tag.id !== id ? [tag] : updated ? [updated] : []));
}

export function removeFieldValues(values: Record<number, FieldValue> | undefined, ids: number[]) {
    const fields = { ...values };
    for (const id of ids) delete fields[id];
    return fields;
}

export interface Idea {
    id: number;
    workingTitle: string;
    titleVariants: string[];
    premise: string;
    notes: string;
    status: IdeaStatus;
    createdAt: string;
    updatedAt: string;
    tags: Tag[];
    fields?: Record<number, FieldValue>;
    matchedScript?: { id: number; label: string };
}

export type IdeaStore = Pick<Idea, 'workingTitle' | 'premise' | 'status'>;
export type IdeaEdit = IdeaStore & Pick<Idea, 'notes'>;
export type IdeaUpdate = Partial<IdeaEdit & Pick<Idea, 'titleVariants'>>;
export const maxIdeaTitleVariants = 100;
export const titleKey = (title: string) => title.trim().normalize('NFKC').toLowerCase();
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
