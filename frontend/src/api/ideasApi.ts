import { createCrudApi } from './crud';
import type { Paginator } from './pagination';
import { studioHttp } from '../composables/useSession';
import type { Idea, IdeaQuery, IdeaStatusCount, IdeaStore, IdeaUpdate } from '../models/Idea.model';

export const ideasApi = createCrudApi<Idea, IdeaStore, IdeaUpdate, IdeaQuery>(studioHttp, '/ideas');

export async function summarizeIdeas(signal?: AbortSignal): Promise<IdeaStatusCount[]> {
    const result = await studioHttp.json<{ data: IdeaStatusCount[] }>('/ideas/summary', { signal });
    return result.data;
}

export async function listIdeas(
    query: IdeaQuery,
    options?: { signal?: AbortSignal },
): Promise<Paginator<Idea>> {
    return ideasApi.index(query, options);
}
