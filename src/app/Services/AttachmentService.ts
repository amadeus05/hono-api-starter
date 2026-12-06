import { and, desc, eq, exists, inArray, or, sql, type GetColumnData } from 'drizzle-orm';
import { sign, verify } from 'hono/jwt';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import { animations, animationVersions } from '../../database/schema/animations';
import { ideas } from '../../database/schema/ideas';
import { media } from '../../database/schema/media';
import { attachmentTags, tags, type Tag } from '../../database/schema/tags';
import type { FieldValue } from '../../database/schema/customFields';
import {
    AttachmentStorage,
    type StoredAttachment,
} from '../../infrastructure/storage/AttachmentStorage';
import {
    attachmentTooLarge,
    formatFor,
    readAttachment,
} from '../../infrastructure/storage/attachmentFormats';
import type { AttachmentUpdate, AttachmentUpload } from '../Http/Requests/AttachmentRequests';
import type { IdeaFieldChanges } from '../Http/Requests/FieldRequests';
import { FieldValueService } from './FieldValueService';
import { tagColumns, TagService } from './TagService';
import { assertWrite, atomicWrite, idsIn } from '../../database/atomicWrite';
import { ideaTarget } from './ideaTarget';

const ticketIssuer = 'what-if-attachment';
const fileColumns = { fileName: media.fileName, disk: media.disk, mimeType: media.mimeType };
const columns = {
    ...fileColumns,
    id: ideaAttachments.id,
    ideaId: ideaAttachments.ideaId,
    variantId: ideaAttachments.variantId,
    note: ideaAttachments.note,
    name: media.name,
    size: media.size,
    createdAt: media.createdAt,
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
        return this.container.resolve(AttachmentStorage);
    }

    async list(ownerId: number, ideaId: number) {
        await this.assertTarget(this.db, ownerId, ideaId);
        const rows: Attachment[] = await this.query(this.db)
            .where(and(eq(ideas.ownerId, ownerId), eq(ideaAttachments.ideaId, ideaId)))
            .orderBy(desc(ideaAttachments.id));
        return this.withMetadata(ownerId, rows);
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
        if (!request.body) {
            throw new AppException('A file is required', 400, undefined, { code: 'FILE_REQUIRED' });
        }
        await this.assertTarget(this.db, ownerId, ideaId, variantId);
        const fileName = crypto.randomUUID();
        const file = { disk: this.container.config.MEDIA_STORAGE, fileName, mimeType: format.mime };
        const input = readAttachment(request.body, format);
        let item: Attachment;
        try {
            await this.storage.write(file, input.chunks);
            const mediaRow = this.db
                .select({ id: media.id })
                .from(media)
                .where(eq(media.fileName, fileName));
            const [, , , [created]] = await atomicWrite(
                this.db,
                [
                    assertWrite(this.db, exists(ideaTarget(this.db, ownerId, ideaId, variantId))),
                    this.db.insert(media).values({
                        ...file,
                        name,
                        size: input.size(),
                        modelType: 'ideas',
                        modelId: ideaId,
                        collectionName: 'attachments',
                    }),
                    this.db
                        .insert(ideaAttachments)
                        .values({ ideaId, variantId, mediaId: sql`(${mediaRow.getSQL()})` }),
                    this.query(this.db).where(eq(media.fileName, fileName)),
                ],
                AppException.resourceNotFound,
            );
            item = created;
        } catch (error) {
            await this.removeFiles([file]);
            throw error;
        }
        return this.present(item);
    }

    async update(ownerId: number, ideaId: number, id: number, dto: AttachmentUpdate) {
        const { name, ...attachment } = dto;
        const target = this.query(this.db).where(this.scope(ownerId, id, ideaId));
        const mediaRow = this.db
            .select({ id: ideaAttachments.mediaId })
            .from(ideaAttachments)
            .where(eq(ideaAttachments.id, id));
        const writes = [];
        if (name !== undefined) {
            writes.push(
                this.db
                    .update(media)
                    .set({ name, updatedAt: new Date() })
                    .where(inArray(media.id, mediaRow)),
            );
        }
        if (Object.keys(attachment).length) {
            writes.push(
                this.db.update(ideaAttachments).set(attachment).where(eq(ideaAttachments.id, id)),
            );
        }
        const results = await atomicWrite(
            this.db,
            [
                assertWrite(
                    this.db,
                    sql`${exists(target)} and ${exists(ideaTarget(this.db, ownerId, ideaId, attachment.variantId))}`,
                ),
                ...writes,
                target,
            ],
            AppException.resourceNotFound,
        );
        const [item] = results[results.length - 1] as Attachment[];
        const [updated] = await this.withMetadata(ownerId, [item]);
        return updated;
    }

    async setTags(ownerId: number, ideaId: number, id: number, tagIds: number[]) {
        const unique = [...new Set(tagIds)];
        const target = this.query(this.db).where(this.scope(ownerId, id, ideaId));
        const tagsOwned = new TagService(this.db, ownerId).allOwned(unique);
        const [[item]] = await atomicWrite(
            this.db,
            [
                target,
                assertWrite(this.db, sql`${exists(target)} and ${tagsOwned}`),
                this.db.delete(attachmentTags).where(eq(attachmentTags.attachmentId, id)),
                ...(unique.length
                    ? [
                          this.db
                              .insert(attachmentTags)
                              .values(unique.map((tagId) => ({ attachmentId: id, tagId }))),
                      ]
                    : []),
            ],
            AppException.resourceNotFound,
        );
        const [updated] = await this.withMetadata(ownerId, [item]);
        return updated;
    }

    async setFields(ownerId: number, ideaId: number, id: number, changes: IdeaFieldChanges) {
        await new FieldValueService(this.db, ownerId, 'attachment').set(id, changes, ideaId);
        const item = await this.find(this.db, ownerId, id, ideaId);
        const [updated] = await this.withMetadata(ownerId, [item]);
        return updated;
    }

    private async withMetadata(ownerId: number, rows: Attachment[]) {
        if (!rows.length) return [];
        const ids = rows.map(({ id }) => id);
        const [tagged, fields] = await Promise.all([
            this.db
                .select({ attachmentId: attachmentTags.attachmentId, ...tagColumns })
                .from(attachmentTags)
                .innerJoin(tags, and(eq(tags.id, attachmentTags.tagId), eq(tags.ownerId, ownerId)))
                .where(idsIn(attachmentTags.attachmentId, ids))
                .orderBy(tags.normalizedName),
            new FieldValueService(this.db, ownerId, 'attachment').list(ids),
        ]);
        const byAttachment = new Map(ids.map((id) => [id, [] as Tag[]]));
        for (const { attachmentId, ...tag } of tagged) byAttachment.get(attachmentId)?.push(tag);
        return Promise.all(
            rows.map((item) => this.present(item, byAttachment.get(item.id), fields.get(item.id))),
        );
    }

    async delete(ownerId: number, ideaId: number, id: number) {
        const target = this.db
            .select({ id: ideaAttachments.mediaId })
            .from(ideaAttachments)
            .innerJoin(ideas, eq(ideas.id, ideaAttachments.ideaId))
            .where(this.scope(ownerId, id, ideaId));
        const [removed] = await this.db
            .delete(media)
            .where(inArray(media.id, target))
            .returning(fileColumns);
        if (!removed) throw AppException.resourceNotFound();
        await this.removeFiles([removed]);
    }

    clearForIdeas(db: AnySqliteDatabase, ownerId: number, ideaId?: number) {
        const scope = and(
            eq(ideas.ownerId, ownerId),
            ideaId === undefined ? undefined : eq(ideas.id, ideaId),
        );
        const ids = db
            .select({ id: ideaAttachments.mediaId })
            .from(ideaAttachments)
            .innerJoin(ideas, eq(ideas.id, ideaAttachments.ideaId))
            .where(scope);
        const animationFiles = db
            .select({ id: animationVersions.mediaId })
            .from(animationVersions)
            .innerJoin(animations, eq(animations.id, animationVersions.animationId))
            .innerJoin(ideas, eq(ideas.id, animations.ideaId))
            .where(scope);
        return db
            .delete(media)
            .where(or(inArray(media.id, ids), inArray(media.id, animationFiles)))
            .returning(fileColumns);
    }

    removeFiles(files: StoredAttachment[]) {
        return this.storage.removeFiles(files);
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
        const stream = request.method === 'HEAD' ? null : await this.storage.open(item, range);
        return new Response(stream, {
            status: range ? 206 : 200,
            headers,
        });
    }

    private query(db: AnySqliteDatabase) {
        return db
            // D1 batch results are keyed by the SQL column name. Keep both IDs distinct.
            .select({ ...columns, mediaId: sql<number>`${media.id}`.as('media_id') })
            .from(ideaAttachments)
            .innerJoin(ideas, eq(ideas.id, ideaAttachments.ideaId))
            .innerJoin(media, eq(media.id, ideaAttachments.mediaId));
    }

    private scope(ownerId: number, id: number, ideaId?: number) {
        return and(
            eq(ideas.ownerId, ownerId),
            eq(ideaAttachments.id, id),
            ideaId === undefined ? undefined : eq(ideaAttachments.ideaId, ideaId),
        );
    }

    private async find(
        db: AnySqliteDatabase,
        ownerId: number,
        id: number,
        ideaId?: number,
    ): Promise<Attachment> {
        const [item] = await this.query(db).where(this.scope(ownerId, id, ideaId));
        if (!item) throw AppException.resourceNotFound();
        return item;
    }

    private async assertTarget(
        db: AnySqliteDatabase,
        ownerId: number,
        ideaId: number,
        variantId?: number,
    ) {
        const [idea] = await ideaTarget(db, ownerId, ideaId, variantId);
        if (!idea) throw AppException.resourceNotFound();
    }

    private async present(
        { id, ownerId, fileName: _fileName, mediaId: _mediaId, disk: _disk, ...item }: Attachment,
        tags: Tag[] = [],
        fields: Record<number, FieldValue> = {},
    ) {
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
        return { ...item, id, tags, fields, url, downloadUrl: `${url}&download=1` };
    }
}

function byteRange(header: string | null, size: number) {
    const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
    if (!match || (!match[1] && !match[2])) return undefined;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    return start >= size || start > end ? false : { start, end };
}
