import type { UploadProgress } from './http';
import { demoStudio } from './ideasApi';
import { studioHttp } from '../composables/useSession';
import type { Attachment, AttachmentUpdate } from '../models/Attachment.model';
import type { FieldChanges } from '../models/Idea.model';

export function createAttachmentsApi(ideaId: number, demo: boolean) {
    const collection = '/ideas/' + ideaId + '/attachments';
    const item = (id: number) => collection + '/' + id;
    return {
        list(signal?: AbortSignal): Promise<{ data: Attachment[] }> {
            return demo ? demoStudio.attachments(ideaId) : studioHttp.json(collection, { signal });
        },
        async upload(
            file: File,
            variantId: number | null,
            onProgress: UploadProgress,
            signal: AbortSignal,
        ): Promise<Attachment> {
            signal.throwIfAborted();
            if (demo) return demoStudio.uploadAttachment(ideaId, file, variantId, onProgress);
            const params = new URLSearchParams({ name: file.name });
            if (variantId !== null) params.set('variantId', String(variantId));
            return studioHttp.upload(collection + '?' + params, file, onProgress, signal);
        },
        update(id: number, json: AttachmentUpdate): Promise<Attachment> {
            return demo
                ? demoStudio.updateAttachment(ideaId, id, json)
                : studioHttp.json(item(id), { method: 'PATCH', json });
        },
        async delete(id: number): Promise<void> {
            if (demo) await demoStudio.deleteAttachment(ideaId, id);
            else await studioHttp.empty(item(id), { method: 'DELETE' });
        },
        setTags(id: number, tagIds: number[]): Promise<Attachment> {
            return demo
                ? demoStudio.setAttachmentTags(ideaId, id, tagIds)
                : studioHttp.json(item(id) + '/tags', { method: 'PUT', json: { tagIds } });
        },
        setFields(id: number, json: FieldChanges): Promise<Attachment> {
            return demo
                ? demoStudio.setAttachmentFields(ideaId, id, json.values, json.newFields, {
                      editedFields: json.editedFields,
                      deletedFieldIds: json.deletedFieldIds,
                  })
                : studioHttp.json(item(id) + '/fields', { method: 'PUT', json });
        },
    };
}

export type AttachmentsApi = ReturnType<typeof createAttachmentsApi>;
