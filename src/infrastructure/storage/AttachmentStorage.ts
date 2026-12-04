import { AppException } from '../../core/AppException';
import type { Container } from '../../core/container';
import { CloudinaryStorage } from './CloudinaryStorage';
import { MediaStorage } from './MediaStorage';

export type StoredAttachment = { disk: string; fileName: string; mimeType: string };

export class AttachmentStorage {
    constructor(private readonly container: Container) {}

    write(file: StoredAttachment, source: AsyncIterable<Uint8Array>) {
        return file.disk === 'cloudinary'
            ? this.container.resolve(CloudinaryStorage).write(file.fileName, file.mimeType, source)
            : this.container.resolve(MediaStorage).writeStream(file.fileName, source);
    }

    async open(file: StoredAttachment & { size: number }, range?: { start: number; end: number }) {
        if (file.disk === 'cloudinary') {
            return this.container
                .resolve(CloudinaryStorage)
                .open(file.fileName, file.mimeType, file.size, range);
        }
        try {
            return await this.container.resolve(MediaStorage).openReadStream(file.fileName, range);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT')
                throw AppException.resourceNotFound();
            throw error;
        }
    }

    async removeFiles(files: StoredAttachment[]) {
        for (const file of files) {
            try {
                if (file.disk === 'cloudinary') {
                    await this.container
                        .resolve(CloudinaryStorage)
                        .remove(file.fileName, file.mimeType);
                } else {
                    await this.container.resolve(MediaStorage).remove(file.fileName);
                }
            } catch {
                console.error('Attachment removal failed', file.disk, file.fileName);
            }
        }
    }
}
