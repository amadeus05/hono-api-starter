import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Container } from '../../core/container';

export class MediaStorage {
    constructor(private readonly container: Container) {}

    async write(fileName: string, bytes: Uint8Array) {
        await mkdir(this.container.config.MEDIA_DIRECTORY, { recursive: true });
        await writeFile(this.path(fileName), bytes, { flag: 'wx' });
    }

    read(fileName: string) {
        return readFile(this.path(fileName));
    }

    remove(fileName: string) {
        return rm(this.path(fileName), { force: true });
    }

    private path(fileName: string) {
        if (!/^[a-f0-9-]{36}$/.test(fileName)) throw new Error('Invalid storage key');
        return join(this.container.config.MEDIA_DIRECTORY, fileName);
    }
}
