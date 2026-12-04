import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Container } from '../../core/container';

export class MediaStorage {
    constructor(private readonly container: Container) {}

    async write(fileName: string, bytes: Uint8Array) {
        await mkdir(this.container.config.MEDIA_DIRECTORY, { recursive: true });
        await writeFile(this.path(fileName), bytes, { flag: 'wx' });
    }

    async writeStream(fileName: string, source: AsyncIterable<Uint8Array>) {
        await mkdir(this.container.config.MEDIA_DIRECTORY, { recursive: true });
        await pipeline(
            Readable.from(source),
            createWriteStream(this.path(fileName), { flags: 'wx' }),
        );
    }

    async openReadStream(fileName: string, options?: { start: number; end: number }) {
        const file = await open(this.path(fileName), 'r');
        return Readable.toWeb(file.createReadStream(options)) as ReadableStream<Uint8Array>;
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
