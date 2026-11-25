import { and, eq, inArray, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { AppException } from '../../core/AppException';
import { media, type Media } from '../../database/schema/media';
import { MediaStorage } from '../../infrastructure/storage/MediaStorage';

export type MediaCollection = { modelType: string; modelId: number; collectionName: string };
export type UploadFile = { name: string; mimeType: string; bytes: Uint8Array };
type MediaTransaction = Parameters<Parameters<AnySqliteDatabase['transaction']>[0]>[0];

export class MediaService {
    constructor(private readonly container: Container) {}

    private get storage() {
        return this.container.resolve(MediaStorage);
    }

    async upload(files: UploadFile[], uploaderId: number) {
        const stored: string[] = [];
        try {
            const records = [];
            for (const file of files) {
                const fileName = crypto.randomUUID();
                await this.storage.write(fileName, file.bytes);
                stored.push(fileName);
                records.push({
                    fileName,
                    name: file.name,
                    mimeType: file.mimeType,
                    size: file.bytes.byteLength,
                    customProperties: { uploaderId },
                });
            }
            return await this.container.db.insert(media).values(records).returning();
        } catch (error) {
            await this.removeFiles(stored);
            throw error;
        }
    }

    async findById(id: number) {
        const [item] = await this.container.db.select().from(media).where(eq(media.id, id));
        if (!item) throw AppException.notFound('Media not found');
        return item;
    }

    read(item: Media) {
        return this.storage.read(item.fileName);
    }

    async delete(item: Media) {
        const scope =
            item.modelId === null || item.modelType === null
                ? this.ownedPending(Number(item.customProperties.uploaderId))
                : this.collectionScope({
                      modelId: item.modelId,
                      modelType: item.modelType,
                      collectionName: item.collectionName,
                  });
        const [deleted] = await this.container.db
            .delete(media)
            .where(and(eq(media.id, item.id), scope))
            .returning({ fileName: media.fileName });
        if (!deleted) throw new AppException('Media changed. Try again.', 409);
        await this.removeFiles([deleted.fileName]);
    }

    async syncSingle(
        db: MediaTransaction,
        target: MediaCollection,
        mediaId: number | null,
        uploaderId: number,
    ) {
        return this.syncMany(db, target, mediaId === null ? [] : [mediaId], uploaderId);
    }

    // Порядок задаёт список ID. Файлы удаляются с диска после коммита транзакции.
    async syncMany(
        db: MediaTransaction,
        target: MediaCollection,
        mediaIds: number[],
        uploaderId: number,
    ) {
        if (
            mediaIds.length > 100 ||
            new Set(mediaIds).size !== mediaIds.length ||
            mediaIds.some((id) => !Number.isSafeInteger(id) || id <= 0)
        ) {
            throw new AppException('Invalid media list', 422, undefined, {
                code: 'INVALID_MEDIA_LIST',
            });
        }

        const scope = this.collectionScope(target);
        if (mediaIds.length > 0) {
            const positions = sql.join(
                mediaIds.map((id, position) => sql`when ${id} then ${position}`),
                sql` `,
            );
            const updated = await db
                .update(media)
                .set({
                    ...target,
                    position: sql`case ${media.id} ${positions} end`,
                    updatedAt: new Date(),
                })
                .where(and(inArray(media.id, mediaIds), or(scope, this.ownedPending(uploaderId))))
                .returning({ id: media.id });
            if (updated.length !== mediaIds.length) {
                throw new AppException('Media is not available for attachment', 403, undefined, {
                    code: 'MEDIA_NOT_ATTACHABLE',
                });
            }
        }

        const previous = await db
            .delete(media)
            .where(mediaIds.length === 0 ? scope : and(scope, notInArray(media.id, mediaIds)))
            .returning({ fileName: media.fileName });
        return previous.map(({ fileName }) => fileName);
    }

    async clearModel(db: AnySqliteDatabase, modelType: string, modelId: number) {
        const previous = await db
            .delete(media)
            .where(and(eq(media.modelType, modelType), eq(media.modelId, modelId)))
            .returning({ fileName: media.fileName });
        return previous.map(({ fileName }) => fileName);
    }

    async cleanOrphans(olderThan: Date) {
        const db = this.container.db;
        const pending = and(
            isNull(media.modelId),
            isNull(media.modelType),
            lte(media.createdAt, olderThan),
        );
        const candidates = db
            .select({ id: media.id })
            .from(media)
            .where(pending)
            .orderBy(media.id)
            .limit(100);
        const deleted = await db
            .delete(media)
            .where(and(pending, inArray(media.id, candidates)))
            .returning({ fileName: media.fileName });
        await this.removeFiles(deleted.map(({ fileName }) => fileName));
        return deleted.length;
    }

    async removeFiles(fileNames: string[]) {
        for (const fileName of fileNames) {
            try {
                await this.storage.remove(fileName);
            } catch (error) {
                console.error('Media file removal failed', fileName, error);
            }
        }
    }

    private ownedPending(uploaderId: number) {
        return and(
            isNull(media.modelId),
            isNull(media.modelType),
            sql`json_extract(${media.customProperties}, '$.uploaderId') = ${uploaderId}`,
        );
    }

    private collectionScope(target: MediaCollection) {
        return and(
            eq(media.modelType, target.modelType),
            eq(media.modelId, target.modelId),
            eq(media.collectionName, target.collectionName),
        );
    }
}
