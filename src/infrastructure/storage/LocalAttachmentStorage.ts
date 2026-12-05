import { AppException } from '../../core/AppException';
import type { Container } from '../../core/container';
import type { AttachmentDriver, AttachmentRange, StoredAttachment } from './AttachmentDriver';
import { MediaStorage } from './MediaStorage';

export class LocalAttachmentStorage implements AttachmentDriver {
    private readonly storage: MediaStorage;

    constructor(container: Container) {
        this.storage = container.resolve(MediaStorage);
    }

    write(file: StoredAttachment, source: AsyncIterable<Uint8Array>) {
        return this.storage.writeStream(file.fileName, source);
    }

    async open(file: StoredAttachment, range?: AttachmentRange) {
        try {
            return await this.storage.openReadStream(file.fileName, range);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT')
                throw AppException.resourceNotFound();
            throw error;
        }
    }

    remove(file: StoredAttachment) {
        return this.storage.remove(file.fileName);
    }
}
