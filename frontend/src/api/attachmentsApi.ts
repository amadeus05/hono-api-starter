import type { UploadProgress } from './http';
import { studioHttp } from '../composables/useSession';
import type { Attachment, AttachmentUpdate } from '../models/Attachment.model';
import type { FieldChanges } from '../models/Idea.model';

export function createAttachmentsApi(ideaId: number) {
    const collection = '/ideas/' + ideaId + '/attachments';
    const item = (id: number) => collection + '/' + id;
    return {
        list(signal?: AbortSignal): Promise<{ data: Attachment[] }> {
            return studioHttp.json(collection, { signal });
        },
        async upload(
            file: File,
            variantId: number | null,
            onProgress: UploadProgress,
            signal: AbortSignal,
        ): Promise<Attachment> {
            signal.throwIfAborted();

            const params = new URLSearchParams({ name: file.name });
            if (variantId !== null) params.set('variantId', String(variantId));
            return studioHttp.upload(collection + '?' + params, file, onProgress, signal);
        },
        update(id: number, json: AttachmentUpdate): Promise<Attachment> {
            return studioHttp.json(item(id), { method: 'PATCH', json });
        },
        async delete(id: number): Promise<void> {
            await studioHttp.empty(item(id), { method: 'DELETE' });
        },
        setTags(id: number, tagIds: number[]): Promise<Attachment> {
            return studioHttp.json(item(id) + '/tags', { method: 'PUT', json: { tagIds } });
        },
        setFields(id: number, json: FieldChanges): Promise<Attachment> {
            return studioHttp.json(item(id) + '/fields', { method: 'PUT', json });
        },
    };
}

export type AttachmentsApi = ReturnType<typeof createAttachmentsApi>;
