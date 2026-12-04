import { and, desc, eq, inArray, type GetColumnData } from 'drizzle-orm';
import { sign, verify } from 'hono/jwt';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import { ideas, scriptVariants } from '../../database/schema/ideas';
import { media } from '../../database/schema/media';
import { MediaStorage } from '../../infrastructure/storage/MediaStorage';
import {
    attachmentTooLarge,
    formatFor,
    readAttachment,
} from '../../infrastructure/storage/attachmentFormats';
import type { AttachmentUpdate, AttachmentUpload } from '../Http/Requests/AttachmentRequests';
import { MediaService } from './MediaService';

const ticketIssuer = 'what-if-attachment';
const columns = {
    id: ideaAttachments.id,
    ideaId: ideaAttachments.ideaId,
    variantId: ideaAttachments.variantId,
    note: ideaAttachments.note,
    name: media.name,
    mimeType: media.mimeType,
    size: media.size,
    createdAt: media.createdAt,
    fileName: media.fileName,
    mediaId: media.id,
    ownerId: ideas.ownerId,
};
type Attachment = { [K in keyof typeof columns]: GetColumnData<(typeof columns)[K]> };

export class AttachmentService {
    constructor(private readonly container: Container) {}

    private get db() {
        return this.container.db;
    }
    private get storage() {
        return this.container.resolve(MediaStorage);
    }

    async list(ownerId: number, ideaId: number) {
        await this.assertTarget(this.db, ownerId, ideaId);
        const rows: Attachment[] = await this.query(this.db)
            .where(and(eq(ideas.ownerId, ownerId), eq(ideaAttachments.ideaId, ideaId)))
            .orderBy(desc(ideaAttachments.id));
        return Promise.all(rows.map((item) => this.present(item)));
    }

    async upload(
        ownerId: number,
        ideaId: number,
        { name, variantId }: AttachmentUpload,
        request: Request,
    ) {
        const format = formatFor(name);
        if (Number(request.headers.get('Content-Length')) > format.limit)
            throw attachmentTooLarge(format.limit);
        if (!request.body) throw AppException.badRequest('A file is required');
        await this.assertTarget(this.db, ownerId, ideaId, variantId);
        const fileName = crypto.randomUUID();
        const input = readAttachment(request.body, format);
        let item: Attachment;
        try {
            await this.storage.writeStream(fileName, input.chunks);
            item = await this.db.transaction(async (db) => {
                await this.assertTarget(db, ownerId, ideaId, variantId);
                const [stored] = await db
                    .insert(media)
                    .values({
                        fileName,
                        name,
                        mimeType: format.mime,
                        size: input.size(),
                        modelType: 'ideas',
                        modelId: ideaId,
                        collectionName: 'attachments',
                    })
                    .returning({ id: media.id });
                const [attachment] = await db
                    .insert(ideaAttachments)
                    .values({
                        ideaId,
                        variantId,
                        mediaId: stored.id,
                    })
                    .returning({ id: ideaAttachments.id });
                return this.find(db, ownerId, attachment.id, ideaId);
            });
        } catch (error) {
            await this.container.resolve(MediaService).removeFiles([fileName]);
            throw error;
        }
        return this.present(item);
    }

    async update(ownerId: number, ideaId: number, id: number, dto: AttachmentUpdate) {
        const item = await this.db.transaction(async (db) => {
            const current = await this.find(db, ownerId, id, ideaId);
            const { name, ...attachment } = dto;
            if (attachment.variantId != null)
                await this.assertTarget(db, ownerId, ideaId, attachment.variantId);
            if (name !== undefined) {
                await db
                    .update(media)
                    .set({ name, updatedAt: new Date() })
                    .where(eq(media.id, current.mediaId));
            }
            if (Object.keys(attachment).length) {
                await db.update(ideaAttachments).set(attachment).where(eq(ideaAttachments.id, id));
            }
            return this.find(db, ownerId, id, ideaId);
        });
        return this.present(item);
    }

    async delete(ownerId: number, ideaId: number, id: number) {
        const removed = await this.db.transaction(async (db) => {
            const item = await this.find(db, ownerId, id, ideaId);
            await db.delete(media).where(eq(media.id, item.mediaId));
            return item.fileName;
        });
        await this.container.resolve(MediaService).removeFiles([removed]);
    }

    async clearForIdeas(db: AnySqliteDatabase, ownerId: number, ideaId?: number) {
        const ids = db
            .select({ id: ideaAttachments.mediaId })
            .from(ideaAttachments)
            .innerJoin(ideas, eq(ideas.id, ideaAttachments.ideaId))
            .where(
                and(
                    eq(ideas.ownerId, ownerId),
                    ideaId === undefined ? undefined : eq(ideas.id, ideaId),
                ),
            );
        const removed = await db
            .delete(media)
            .where(inArray(media.id, ids))
            .returning({ fileName: media.fileName });
        return removed.map(({ fileName }: { fileName: string }) => fileName);
    }

    async serve(id: number, ticket: string | undefined, request: Request, download: boolean) {
        let ownerId: number;
        try {
            const claims = await verify(ticket ?? '', this.container.config.JWT_SECRET, 'HS256');
            if (
                claims.iss !== ticketIssuer ||
                claims.sub !== String(id) ||
                typeof claims.exp !== 'number' ||
                typeof claims.ownerId !== 'number' ||
                !Number.isSafeInteger(claims.ownerId)
            )
                throw new Error();
            ownerId = claims.ownerId;
        } catch {
            throw AppException.resourceNotFound();
        }
        const item = await this.find(this.db, ownerId, id);
        const range = byteRange(request.headers.get('Range'), item.size);
        const headers = new Headers({
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'private, no-store',
            'Content-Type': item.mimeType,
            'Referrer-Policy': 'no-referrer',
            'X-Content-Type-Options': 'nosniff',
        });
        const safeName = encodeURIComponent(Buffer.from(item.name).toString('utf8')).replace(
            /['()*]/g,
            (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase(),
        );
        headers.set(
            'Content-Disposition',
            `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${safeName}`,
        );
        if (item.mimeType === 'image/svg+xml') {
            headers.set(
                'Content-Security-Policy',
                "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
            );
        }
        if (range === false) {
            headers.set('Content-Range', `bytes */${item.size}`);
            return new Response(null, { status: 416, headers });
        }
        if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${item.size}`);
        headers.set('Content-Length', String(range ? range.end - range.start + 1 : item.size));
        const stream =
            request.method === 'HEAD'
                ? null
                : await this.storage
                      .openReadStream(item.fileName, range)
                      .catch((error: NodeJS.ErrnoException) => {
                          if (error.code === 'ENOENT') throw AppException.resourceNotFound();
                          throw error;
                      });
        return new Response(stream, {
            status: range ? 206 : 200,
            headers,
        });
    }

    private query(db: AnySqliteDatabase) {
        return db
            .select(columns)
            .from(ideaAttachments)
            .innerJoin(ideas, eq(ideas.id, ideaAttachments.ideaId))
            .innerJoin(media, eq(media.id, ideaAttachments.mediaId));
    }

    private async find(
        db: AnySqliteDatabase,
        ownerId: number,
        id: number,
        ideaId?: number,
    ): Promise<Attachment> {
        const [item] = await this.query(db).where(
            and(
                eq(ideas.ownerId, ownerId),
                eq(ideaAttachments.id, id),
                ideaId === undefined ? undefined : eq(ideaAttachments.ideaId, ideaId),
            ),
        );
        if (!item) throw AppException.resourceNotFound();
        return item;
    }

    private async assertTarget(
        db: AnySqliteDatabase,
        ownerId: number,
        ideaId: number,
        variantId?: number,
    ) {
        const [idea] = await db
            .select({ id: ideas.id })
            .from(ideas)
            .where(and(eq(ideas.id, ideaId), eq(ideas.ownerId, ownerId)));
        if (!idea) throw AppException.resourceNotFound();
        if (variantId === undefined) return;
        const [variant] = await db
            .select({ id: scriptVariants.id })
            .from(scriptVariants)
            .where(and(eq(scriptVariants.id, variantId), eq(scriptVariants.ideaId, ideaId)));
        if (!variant) throw AppException.resourceNotFound();
    }

    private async present({
        id,
        ownerId,
        fileName: _fileName,
        mediaId: _mediaId,
        ...item
    }: Attachment) {
        const ticket = await sign(
            {
                iss: ticketIssuer,
                sub: String(id),
                ownerId,
                exp: Math.floor(Date.now() / 1000) + 3600,
            },
            this.container.config.JWT_SECRET,
            'HS256',
        );
        const url = `/api/v1/idea-files/${id}?ticket=${encodeURIComponent(ticket)}`;
        return { ...item, id, url, downloadUrl: `${url}&download=1` };
    }
}

function byteRange(header: string | null, size: number) {
    const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
    if (!match || (!match[1] && !match[2])) return undefined;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    return start >= size || start > end ? false : { start, end };
}
