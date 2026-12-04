import { demoClient } from '../../../web/client.js';
import { createCrudApi } from './crud';
import type { Paginator } from './pagination';
import { studioHttp, useSession } from '../composables/useSession';
import {
    fieldKinds,
    type Field,
    type Idea,
    type IdeaQuery,
    type IdeaStore,
    type IdeaUpdate,
    type Tag,
} from '../models/Idea.model';

export const ideasApi = createCrudApi<Idea, IdeaStore, IdeaUpdate, IdeaQuery>(studioHttp, '/ideas');

export const demoStudio = demoClient();
const { profile } = useSession();

export async function listIdeas(
    query: IdeaQuery,
    options?: { signal?: AbortSignal },
): Promise<Paginator<Idea>> {
    if (profile.value) return ideasApi.index(query, options);
    const result = await demoStudio.list({
        ...query,
        status: query.status,
        tagId: query.tagId,
        tagScope: query.tagScope,
        fieldId: query.fieldId,
        fieldScope: query.fieldScope,
        fieldValue: query.fieldValue,
        fieldMin: query.fieldMin,
        fieldMax: query.fieldMax,
    });
    return {
        data: result.data,
        meta: { ...result.meta, page: query.page, perPage: query.perPage },
    };
}

export function listTags(signal?: AbortSignal): Promise<{ data: Tag[] }> {
    return profile.value ? studioHttp.json('/tags', { signal }) : demoStudio.tags();
}
export async function listFields(signal?: AbortSignal): Promise<{ data: Field[] }> {
    if (profile.value) return studioHttp.json('/fields', { signal });
    const { data } = await demoStudio.fields();
    return {
        data: data.flatMap((field) => {
            const kind = fieldKinds.find((value) => value === field.kind);
            return kind ? [{ ...field, kind }] : [];
        }),
    };
}
