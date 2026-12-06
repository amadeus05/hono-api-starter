import { and, asc, eq } from 'drizzle-orm';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import { media, type Media } from '../../database/schema/media';
import type { DetailLoader } from '../../core/loaders/DetailLoader';
import { idsIn } from '../../database/atomicWrite';

export class MediaLoader<TItem extends { id: number }> implements DetailLoader<TItem> {
    constructor(
        private readonly db: AnySqliteDatabase,
        private readonly modelType: string,
        private readonly collectionName: string,
        private readonly assign: (item: TItem, files: Media[]) => void,
    ) {}

    async load(items: TItem[]) {
        if (items.length === 0) return;
        const files = await this.db
            .select()
            .from(media)
            .where(
                and(
                    eq(media.modelType, this.modelType),
                    eq(media.collectionName, this.collectionName),
                    idsIn(
                        media.modelId,
                        items.map(({ id }) => id),
                    ),
                ),
            )
            .orderBy(asc(media.position), asc(media.id));

        const byModel = new Map<number, Media[]>();
        for (const file of files) {
            if (file.modelId === null) continue;
            const group = byModel.get(file.modelId) ?? [];
            group.push(file);
            byModel.set(file.modelId, group);
        }

        for (const item of items) this.assign(item, byModel.get(item.id) ?? []);
    }
}
