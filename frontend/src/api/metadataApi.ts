import { studioHttp } from '../composables/useSession';
import {
    type Field,
    type FieldChanges,
    type FieldDefinition,
    type Idea,
    type Tag,
    type TagDraft,
} from '../models/Idea.model';

const tagPath = (id: number) => '/tags/' + id;
const fieldPath = (id: number) => '/fields/' + id;

export function createMetadataApi() {
    return {
        listTags(signal: AbortSignal): Promise<{ data: Tag[] }> {
            return studioHttp.json('/tags', { signal });
        },
        listFields(signal: AbortSignal): Promise<{ data: Field[] }> {
            return studioHttp.json('/fields', { signal });
        },
        createTag(json: TagDraft): Promise<Tag> {
            return studioHttp.json('/tags', { method: 'POST', json });
        },
        updateTag(id: number, json: TagDraft): Promise<Tag> {
            return studioHttp.json(tagPath(id), { method: 'PATCH', json });
        },
        async deleteTag(id: number): Promise<void> {
            await studioHttp.empty(tagPath(id), { method: 'DELETE' });
        },
        async createField(json: FieldDefinition): Promise<Field> {
            return studioHttp.json('/fields', { method: 'POST', json });
        },
        async updateField(id: number, json: FieldDefinition): Promise<Field> {
            return studioHttp.json(fieldPath(id), { method: 'PATCH', json });
        },
        async deleteField(id: number): Promise<void> {
            await studioHttp.empty(fieldPath(id), { method: 'DELETE' });
        },
        setIdeaTags(id: number, tagIds: number[]): Promise<Idea> {
            return studioHttp.json('/ideas/' + id + '/tags', { method: 'PUT', json: { tagIds } });
        },
        setIdeaFields(id: number, json: FieldChanges): Promise<Idea> {
            return studioHttp.json('/ideas/' + id + '/fields', { method: 'PUT', json });
        },
    };
}

export type MetadataApi = ReturnType<typeof createMetadataApi>;
