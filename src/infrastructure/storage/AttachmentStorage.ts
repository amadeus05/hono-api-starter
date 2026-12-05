import { AppException } from '../../core/AppException';
import type { Container } from '../../core/container';
import type { AttachmentDriver, AttachmentRange, StoredAttachment } from './AttachmentDriver';
import { CloudinaryStorage } from './CloudinaryStorage';
import { LocalAttachmentStorage } from './LocalAttachmentStorage';

export type { StoredAttachment } from './AttachmentDriver';

const drivers = new Map<string, new (container: Container) => AttachmentDriver>([
    ['local', LocalAttachmentStorage],
    ['cloudinary', CloudinaryStorage],
]);

export class AttachmentStorage {
    constructor(private readonly container: Container) {}

    private driver(disk: string) {
        const Driver = drivers.get(disk);
        if (!Driver) {
            throw new AppException('Media storage driver is unavailable', 503, undefined, {
                code: 'MEDIA_STORAGE_UNAVAILABLE',
            });
        }
        return this.container.resolve(Driver);
    }

    write(file: StoredAttachment, source: AsyncIterable<Uint8Array>) {
        return this.driver(file.disk).write(file, source);
    }

    async open(file: StoredAttachment & { size: number }, range?: AttachmentRange) {
        return this.driver(file.disk).open(file, range);
    }

    async removeFiles(files: StoredAttachment[]) {
        for (const file of files) {
            try {
                await this.driver(file.disk).remove(file);
            } catch {
                console.error('Attachment removal failed', file.disk, file.fileName);
            }
        }
    }
}
