import { demoStudio } from './ideasApi';
import { studioHttp } from '../composables/useSession';
import {
    fieldKinds,
    type Field,
    type FieldChanges,
    type FieldDefinition,
    type Idea,
    type Tag,
    type TagDraft,
} from '../models/Idea.model';

const tagPath = (id: number) => '/tags/' + id;
const fieldPath = (id: number) => '/fields/' + id;

export function createMetadataApi(demo: boolean) {
    return {
        listTags(signal: AbortSignal): Promise<{ data: Tag[] }> {
            return demo ? demoStudio.tags() : studioHttp.json('/tags', { signal });
        },
        listFields(signal: AbortSignal): Promise<{ data: Field[] }> {
            if (!demo) return studioHttp.json('/fields', { signal });
            return demoStudio.fields().then(({ data }) => ({
                data: data.flatMap((field) => {
                    const kind = fieldKinds.find((option) => option === field.kind);
                    return kind ? [{ ...field, kind }] : [];
                }),
            }));
        },
        createTag(json: TagDraft): Promise<Tag> {
            return demo
                ? demoStudio.createTag(json)
                : studioHttp.json('/tags', { method: 'POST', json });
        },
        updateTag(id: number, json: TagDraft): Promise<Tag> {
            return demo
                ? demoStudio.updateTag(id, json)
                : studioHttp.json(tagPath(id), { method: 'PATCH', json });
        },
        async deleteTag(id: number): Promise<void> {
            if (demo) await demoStudio.deleteTag(id);
            else await studioHttp.empty(tagPath(id), { method: 'DELETE' });
        },
        async createField(json: FieldDefinition): Promise<Field> {
            if (!demo) return studioHttp.json('/fields', { method: 'POST', json });
            return { ...(await demoStudio.createField(json)), kind: json.kind };
        },
        async updateField(id: number, json: FieldDefinition): Promise<Field> {
            if (!demo) return studioHttp.json(fieldPath(id), { method: 'PATCH', json });
            return { ...(await demoStudio.updateField(id, json)), kind: json.kind };
        },
        async deleteField(id: number): Promise<void> {
            if (demo) await demoStudio.deleteField(id);
            else await studioHttp.empty(fieldPath(id), { method: 'DELETE' });
        },
        setIdeaTags(id: number, tagIds: number[]): Promise<Idea> {
            return demo
                ? demoStudio.setIdeaTags(id, tagIds)
                : studioHttp.json('/ideas/' + id + '/tags', { method: 'PUT', json: { tagIds } });
        },
        setIdeaFields(id: number, json: FieldChanges): Promise<Idea> {
            return demo
                ? demoStudio.setIdeaFields(id, json.values, json.newFields, {
                      editedFields: json.editedFields,
                      deletedFieldIds: json.deletedFieldIds,
                  })
                : studioHttp.json('/ideas/' + id + '/fields', { method: 'PUT', json });
        },
    };
}

export type MetadataApi = ReturnType<typeof createMetadataApi>;
