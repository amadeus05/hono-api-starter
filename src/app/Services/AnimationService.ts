import { and, asc, desc, eq, exists, sql } from 'drizzle-orm';
import { sign, verify } from 'hono/jwt';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { animations, animationVersions } from '../../database/schema/animations';
import { ideas } from '../../database/schema/ideas';
import { media } from '../../database/schema/media';
import { AttachmentStorage } from '../../infrastructure/storage/AttachmentStorage';
import { attachmentTooLarge, readAttachment } from '../../infrastructure/storage/attachmentFormats';
import type { CreateAnimation, UploadAnimation } from '../Http/Requests/AnimationRequests';
import { assertWrite, atomicWrite, idsIn } from '../../database/atomicWrite';
import { ideaTarget } from './ideaTarget';

const issuer = 'what-if-animation';
const htmlFormat = {
    limit: 20 * 1024 * 1024,
    matches: (bytes: Buffer) =>
        /^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html\b|<[a-z][a-z\d:-]*(?:\s|\/?>))/i.test(
            bytes.toString('utf8'),
        ),
};
const previewPolicy =
    "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' blob: data:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

export class AnimationService {
    constructor(private readonly container: Container) {}

    private get db() {
        return this.container.db;
    }
    private get storage() {
        return this.container.resolve(AttachmentStorage);
    }

    async list(ownerId: number, ideaId: number) {
        const [idea] = await ideaTarget(this.db, ownerId, ideaId);
        if (!idea) throw AppException.resourceNotFound();
        const records: (typeof animations.$inferSelect)[] = await this.db
            .select()
            .from(animations)
            .where(eq(animations.ideaId, ideaId))
            .orderBy(asc(animations.id));
        if (!records.length) return [];
        const versions = await this.versionQuery(this.db)
            .where(
                and(
                    eq(ideas.ownerId, ownerId),
                    idsIn(
                        animationVersions.animationId,
                        records.map(({ id }) => id),
                    ),
                ),
            )
            .orderBy(desc(animationVersions.number));
        const byAnimation = new Map<number, Awaited<ReturnType<AnimationService['present']>>[]>();
        for (const version of await Promise.all(
            versions.map((version: Version) => this.present(version)),
        )) {
            const group = byAnimation.get(version.animationId) ?? [];
            group.push(version);
            byAnimation.set(version.animationId, group);
        }
        return records.map((record) => ({ ...record, versions: byAnimation.get(record.id) ?? [] }));
    }

    async create(ownerId: number, ideaId: number, { label, variantId }: CreateAnimation) {
        const [, [created]] = await atomicWrite(
            this.db,
            [
                assertWrite(this.db, exists(ideaTarget(this.db, ownerId, ideaId, variantId))),
                this.db.insert(animations).values({ ideaId, label, variantId }).returning(),
            ],
            AppException.resourceNotFound,
        );
        return { ...created, versions: [] };
    }

    async upload(
        ownerId: number,
        ideaId: number,
        animationId: number,
        dto: UploadAnimation,
        request: Request,
    ) {
        await this.requireAnimation(this.db, ownerId, ideaId, animationId);
        if (Number(request.headers.get('Content-Length')) > htmlFormat.limit)
            throw attachmentTooLarge(htmlFormat.limit);
        if (!request.body) {
            throw new AppException('An HTML file is required', 400, undefined, {
                code: 'HTML_REQUIRED',
            });
        }
        const file = {
            disk: this.container.config.MEDIA_STORAGE,
            fileName: crypto.randomUUID(),
            mimeType: 'text/html',
        };
        const input = readAttachment(request.body, htmlFormat);
        let version: Version;
        try {
            await this.storage.write(file, input.chunks);
            const mediaRow = this.db
                .select({ id: media.id })
                .from(media)
                .where(eq(media.fileName, file.fileName));
            const nextNumber = this.db
                .select({
                    number: sql<number>`coalesce(max(${animationVersions.number}), 0) + 1`,
                })
                .from(animationVersions)
                .where(eq(animationVersions.animationId, animationId));
            const [, , , [created]] = await atomicWrite(
                this.db,
                [
                    assertWrite(
                        this.db,
                        exists(this.animationTarget(this.db, ownerId, ideaId, animationId)),
                    ),
                    this.db.insert(media).values({
                        ...file,
                        name: dto.name,
                        size: input.size(),
                        modelType: 'animations',
                        modelId: animationId,
                        collectionName: 'versions',
                    }),
                    this.db.insert(animationVersions).values({
                        animationId,
                        mediaId: sql`(${mediaRow.getSQL()})`,
                        number: sql`(${nextNumber.getSQL()})`,
                        note: dto.note,
                    }),
                    this.versionQuery(this.db).where(eq(media.fileName, file.fileName)),
                ],
                AppException.resourceNotFound,
            );
            version = created;
        } catch (error) {
            await this.storage.removeFiles([file]);
            throw error;
        }
        return this.present(version);
    }

    async setCurrent(ownerId: number, ideaId: number, animationId: number, versionId: number) {
        const target = this.db
            .select({ id: animationVersions.id })
            .from(animationVersions)
            .where(
                and(
                    eq(animationVersions.animationId, animationId),
                    eq(animationVersions.id, versionId),
                ),
            );
        await atomicWrite(
            this.db,
            [
                assertWrite(
                    this.db,
                    sql`${exists(this.animationTarget(this.db, ownerId, ideaId, animationId))} and ${exists(target)}`,
                ),
                this.db
                    .update(animationVersions)
                    .set({ current: false })
                    .where(
                        and(
                            eq(animationVersions.animationId, animationId),
                            eq(animationVersions.current, true),
                        ),
                    ),
                this.db
                    .update(animationVersions)
                    .set({ current: true })
                    .where(eq(animationVersions.id, versionId)),
            ],
            AppException.resourceNotFound,
        );
    }

    async file(id: number, ticket: string, download: boolean) {
        const ownerId = await this.verifyTicket(ticket, id);
        const version = await this.requireVersion(this.db, ownerId, id);
        const headers = new Headers({
            'Cache-Control': 'private, no-store',
            'Content-Length': String(version.size),
            'Content-Type': download ? 'application/octet-stream' : 'text/html; charset=utf-8',
            'Referrer-Policy': 'no-referrer',
            'X-Content-Type-Options': 'nosniff',
        });
        if (download) {
            const name = encodeURIComponent(Buffer.from(version.name).toString('utf8')).replace(
                /['()*]/g,
                (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase(),
            );
            headers.set('Content-Disposition', `attachment; filename*=UTF-8''${name}`);
        } else headers.set('Content-Security-Policy', previewPolicy);
        return new Response(await this.storage.open(version), { headers });
    }

    private animationTarget(
        db: AnySqliteDatabase,
        ownerId: number,
        ideaId: number,
        animationId: number,
    ) {
        return db
            .select({ id: animations.id })
            .from(animations)
            .innerJoin(ideas, eq(ideas.id, animations.ideaId))
            .where(
                and(
                    eq(ideas.ownerId, ownerId),
                    eq(ideas.id, ideaId),
                    eq(animations.id, animationId),
                ),
            );
    }

    private async requireAnimation(
        db: AnySqliteDatabase,
        ownerId: number,
        ideaId: number,
        animationId: number,
    ) {
        const [item] = await this.animationTarget(db, ownerId, ideaId, animationId);
        if (!item) throw AppException.resourceNotFound();
    }

    private versionQuery(db: AnySqliteDatabase) {
        return db
            .select({
                id: animationVersions.id,
                animationId: animationVersions.animationId,
                number: animationVersions.number,
                note: animationVersions.note,
                current: animationVersions.current,
                name: media.name,
                size: media.size,
                createdAt: media.createdAt,
                disk: media.disk,
                fileName: media.fileName,
                mimeType: media.mimeType,
                ownerId: ideas.ownerId,
            })
            .from(animationVersions)
            .innerJoin(media, eq(media.id, animationVersions.mediaId))
            .innerJoin(animations, eq(animations.id, animationVersions.animationId))
            .innerJoin(ideas, eq(ideas.id, animations.ideaId));
    }

    private async requireVersion(
        db: AnySqliteDatabase,
        ownerId: number,
        id: number,
    ): Promise<Version> {
        const [item] = await this.versionQuery(db).where(
            and(eq(ideas.ownerId, ownerId), eq(animationVersions.id, id)),
        );
        if (!item) throw AppException.resourceNotFound();
        return item;
    }

    private async present({
        id,
        ownerId,
        fileName: _fileName,
        disk: _disk,
        mimeType: _mime,
        ...item
    }: Version) {
        const ticket = await sign(
            { iss: issuer, sub: String(id), ownerId, exp: Math.floor(Date.now() / 1000) + 3600 },
            this.container.config.JWT_SECRET,
            'HS256',
        );
        const url = `/api/v1/animation-files/${id}?ticket=${encodeURIComponent(ticket)}`;
        return { ...item, id, url, downloadUrl: `${url}&download=1` };
    }

    private async verifyTicket(ticket: string, id: number) {
        try {
            const claims = await verify(ticket, this.container.config.JWT_SECRET, 'HS256');
            if (
                claims.iss === issuer &&
                claims.sub === String(id) &&
                typeof claims.exp === 'number' &&
                typeof claims.ownerId === 'number' &&
                Number.isSafeInteger(claims.ownerId)
            )
                return claims.ownerId;
        } catch {
            throw AppException.resourceNotFound();
        }
        throw AppException.resourceNotFound();
    }
}

type Version = {
    id: number;
    animationId: number;
    number: number;
    note: string;
    current: boolean;
    name: string;
    size: number;
    createdAt: Date;
    disk: string;
    fileName: string;
    mimeType: string;
    ownerId: number;
};
