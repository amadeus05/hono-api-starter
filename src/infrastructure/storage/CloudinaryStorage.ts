import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { v2 as cloudinary, type UploadApiOptions } from 'cloudinary';
import { AppException } from '../../core/AppException';
import type { Container } from '../../core/container';
import type { AttachmentDriver, AttachmentRange, StoredAttachment } from './AttachmentDriver';

const types: Record<string, { resource: 'video' | 'image' | 'raw'; format: string }> = {
    'image/png': { resource: 'image', format: 'png' },
    'image/jpeg': { resource: 'image', format: 'jpg' },
    'image/gif': { resource: 'image', format: 'gif' },
    'image/webp': { resource: 'image', format: 'webp' },
    'image/svg+xml': { resource: 'image', format: 'svg' },
    'audio/mpeg': { resource: 'video', format: 'mp3' },
    'video/mp4': { resource: 'video', format: 'mp4' },
    'video/webm': { resource: 'video', format: 'webm' },
    'text/html': { resource: 'raw', format: 'html' },
};

export class CloudinaryStorage implements AttachmentDriver {
    constructor(container: Container) {
        const credentials = container.config.cloudinary;
        if (!credentials)
            throw new AppException('Cloudinary credentials are unavailable', 503, undefined, {
                code: 'MEDIA_STORAGE_UNAVAILABLE',
            });
        cloudinary.config({
            cloud_name: credentials.cloudName,
            api_key: credentials.apiKey,
            api_secret: credentials.apiSecret,
            secure: true,
        });
    }

    async write({ fileName, mimeType }: StoredAttachment, source: AsyncIterable<Uint8Array>) {
        const options: UploadApiOptions = {
            public_id: this.publicId(fileName, mimeType),
            resource_type: this.typeFor(mimeType).resource,
            type: 'authenticated',
            overwrite: false,
            timeout: 120_000,
        };
        // Video limits can exceed the unchunked upload limit.
        const upload = mimeType.startsWith('video/')
            ? cloudinary.uploader.upload_chunked_stream
            : cloudinary.uploader.upload_stream;
        let stream: ReturnType<typeof upload>;
        const finished = new Promise<void>((resolve, reject) => {
            stream = upload(options, (error, result) => {
                if (error || !result) reject(this.unavailable('upload', error?.http_code));
                else resolve();
            });
        });
        try {
            await Promise.all([pipeline(Readable.from(source), stream!), finished]);
        } catch (error) {
            if (error instanceof AppException) throw error;
            throw this.unavailable('upload');
        }
    }

    async open(
        { fileName, mimeType, size }: StoredAttachment & { size: number },
        range?: AttachmentRange,
    ) {
        const { resource, format } = this.typeFor(mimeType);
        const url = cloudinary.url(this.publicId(fileName, mimeType), {
            resource_type: resource,
            format: resource === 'raw' ? undefined : format,
            type: 'authenticated',
            secure: true,
            sign_url: true,
            // The SDK's optional URL analytics reads package.json using Node's __dirname.
            analytics: false,
        });
        const connection = new AbortController();
        const timeout = setTimeout(() => connection.abort(), 30_000);
        const response = await fetch(url, {
            headers: {
                'Accept-Encoding': 'identity',
                ...(range && { Range: `bytes=${range.start}-${range.end}` }),
            },
            signal: connection.signal,
        })
            .catch(() => {
                throw this.unavailable('read');
            })
            .finally(() => clearTimeout(timeout));
        const expectedRange = range && `bytes ${range.start}-${range.end}/${size}`;
        if (
            response.status !== (range ? 206 : 200) ||
            !response.body ||
            (expectedRange && response.headers.get('Content-Range') !== expectedRange)
        ) {
            await response.body?.cancel();
            if (response.status === 404) throw AppException.resourceNotFound();
            throw this.unavailable('read', response.status);
        }
        return response.body;
    }

    async remove({ fileName, mimeType }: StoredAttachment) {
        const result = await cloudinary.uploader
            .destroy(this.publicId(fileName, mimeType), {
                resource_type: this.typeFor(mimeType).resource,
                type: 'authenticated',
                invalidate: true,
            })
            .catch((error: { http_code?: number }) => {
                throw this.unavailable('delete', error?.http_code);
            });
        if (result.result !== 'ok' && result.result !== 'not found')
            throw this.unavailable('delete');
    }

    private typeFor(mimeType: string) {
        const type = Object.hasOwn(types, mimeType) ? types[mimeType] : undefined;
        if (!type) throw new Error('Unsupported Cloudinary media type');
        return type;
    }

    private publicId(fileName: string, mimeType: string) {
        if (!/^[a-f0-9-]{36}$/.test(fileName)) throw new Error('Invalid storage key');
        const { resource, format } = this.typeFor(mimeType);
        return `what-if/${fileName}${resource === 'raw' ? `.${format}` : ''}`;
    }

    private unavailable(action: string, status?: number) {
        return new AppException(
            `Cloudinary ${action} failed${status ? ` (HTTP ${status})` : ''}`,
            502,
            undefined,
            {
                code: 'MEDIA_STORAGE_UNAVAILABLE',
            },
        );
    }
}
