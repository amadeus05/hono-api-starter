import { BaseResource } from '../../../core/BaseResource';
import type { Media } from '../../../database/schema/media';

export class MediaResource extends BaseResource<Media> {
    toJSON() {
        const file = this.raw;
        return {
            id: file.id,
            url: `/api/v1/media/${file.id}/file`,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size,
            modelType: file.modelType,
            modelId: file.modelId,
            collectionName: file.collectionName,
            position: file.position,
            createdAt: this.formatDate(file.createdAt),
            updatedAt: this.formatDate(file.updatedAt),
        };
    }
}
