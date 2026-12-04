import type { FieldValue, Tag } from './Idea.model';

export interface Script {
    id: number;
    ideaId: number;
    label: string;
    draftText: string;
    revision: number;
    updatedAt?: string;
    tags?: Tag[];
    fields?: Record<number, FieldValue>;
}

export interface ScriptVersion {
    id: number;
    variantId: number;
    label: string;
    sourceRevision: number;
    createdAt: string;
}

export type ScriptSnapshot = ScriptVersion & { body: string };

export function versionLabel(label: string) {
    return label === 'Before restore' ? 'Перед восстановлением' : label;
}
