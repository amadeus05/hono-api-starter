import { AppException } from '../../core/AppException';

const MiB = 1024 * 1024;
const imageLimit = 10 * MiB;
const videoLimit = 128 * MiB;
const bytes = (source: Buffer, signature: number[]) =>
    signature.every((byte, i) => source[i] === byte);
const ascii = (source: Buffer, marker: string, offset = 0) =>
    source.toString('ascii', offset, offset + marker.length) === marker;

const formats = {
    png: ['image/png', imageLimit, (b: Buffer) => bytes(b, [137, 80, 78, 71, 13, 10, 26, 10])],
    jpg: ['image/jpeg', imageLimit, (b: Buffer) => bytes(b, [255, 216, 255])],
    webp: ['image/webp', imageLimit, (b: Buffer) => ascii(b, 'RIFF') && ascii(b, 'WEBP', 8)],
    gif: ['image/gif', imageLimit, (b: Buffer) => ascii(b, 'GIF87a') || ascii(b, 'GIF89a')],
    svg: [
        'image/svg+xml',
        2 * MiB,
        (b: Buffer) =>
            /^(?:\s|\uFEFF)*(?:<\?xml\s[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg(?=\s|>|\/>)/u.test(
                b.toString('utf8'),
            ),
    ],
    mp3: [
        'audio/mpeg',
        40 * MiB,
        (b: Buffer) =>
            (ascii(b, 'ID3') && b.length >= 10) ||
            (b.length >= 4 &&
                b[0] === 0xff &&
                (b[1] & 0xe6) === 0xe2 &&
                (b[2] & 0xf0) > 0 &&
                (b[2] & 0xf0) !== 0xf0),
    ],
    mp4: ['video/mp4', videoLimit, (b: Buffer) => b.length >= 12 && ascii(b, 'ftyp', 4)],
    webm: [
        'video/webm',
        videoLimit,
        (b: Buffer) => bytes(b, [0x1a, 0x45, 0xdf, 0xa3]) && b.includes('webm'),
    ],
} as const;

export function formatFor(name: string) {
    const extension = name.split('.').pop()?.toLowerCase() ?? '';
    const key = extension === 'jpeg' ? 'jpg' : extension;
    if (!Object.hasOwn(formats, key)) {
        throw new AppException('Unsupported attachment format', 415, undefined, {
            code: 'ATTACHMENT_FORMAT',
        });
    }
    const [mime, limit, matches] = formats[key as keyof typeof formats];
    return { mime, limit, matches };
}

export function attachmentTooLarge(limit: number) {
    return new AppException('Attachment is too large', 413, undefined, {
        code: 'ATTACHMENT_TOO_LARGE',
        params: { maxMiB: limit / MiB },
    });
}

export function readAttachment(
    source: ReadableStream<Uint8Array>,
    format: { limit: number; matches: (bytes: Buffer) => boolean },
) {
    let size = 0;
    async function* checked() {
        const reader = source.getReader();
        const prefix = Buffer.alloc(4096);
        let filled = 0;
        let verified = false;
        let finished = false;
        const verify = () => {
            if (!format.matches(prefix.subarray(0, filled))) {
                throw new AppException('The file does not match its extension', 415, undefined, {
                    code: 'ATTACHMENT_FORMAT',
                });
            }
        };
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) {
                    finished = true;
                    if (!verified) {
                        verify();
                        yield prefix.subarray(0, filled);
                    }
                    return;
                }
                size += value.byteLength;
                if (size > format.limit) throw attachmentTooLarge(format.limit);
                if (verified) {
                    yield value;
                } else {
                    const length = Math.min(value.byteLength, prefix.length - filled);
                    prefix.set(value.subarray(0, length), filled);
                    filled += length;
                    if (filled === prefix.length) {
                        verify();
                        verified = true;
                        yield prefix;
                        if (value.byteLength > length) yield value.subarray(length);
                    }
                }
            }
        } finally {
            if (!finished) await reader.cancel().catch(() => undefined);
            reader.releaseLock();
        }
    }
    return { chunks: checked(), size: () => size };
}
