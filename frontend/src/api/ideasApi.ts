import { demoClient } from '../../../web/client.js';
import { createCrudApi } from './crud';
import type { Paginator } from './pagination';
import { studioHttp, useSession } from '../composables/useSession';
import type { Idea, IdeaQuery, IdeaStatusCount, IdeaStore, IdeaUpdate } from '../models/Idea.model';

export const ideasApi = createCrudApi<Idea, IdeaStore, IdeaUpdate, IdeaQuery>(studioHttp, '/ideas');

export const demoStudio = demoClient();
const { profile } = useSession();

export async function summarizeIdeas(signal?: AbortSignal): Promise<IdeaStatusCount[]> {
    const result = profile.value
        ? await studioHttp.json<{ data: IdeaStatusCount[] }>('/ideas/summary', { signal })
        : demoStudio.summarizeIdeas();
    return result.data;
}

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
