import { and, asc, eq, inArray, ne, notExists } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import { tags, type Tag } from '../../database/schema/tags';

export const tagColumns = { id: tags.id, name: tags.name, color: tags.color };
export const normalizeTag = (value: string) => value.trim().normalize('NFKC').toLowerCase();

export class TagService {
    constructor(
        private readonly db: AnySqliteDatabase,
        private readonly ownerId: number,
    ) {}

    list(): Promise<Tag[]> {
        return this.db
            .select(tagColumns)
            .from(tags)
            .where(this.scope())
            .orderBy(asc(tags.normalizedName));
    }

    async requireOwned(ids: number[]) {
        if (!ids.length) return;
        const owned = await this.db
            .select({ id: tags.id })
            .from(tags)
            .where(and(this.scope(), inArray(tags.id, ids)));
        if (owned.length !== ids.length) throw AppException.resourceNotFound();
    }

    async create({ name, color }: Omit<Tag, 'id'>): Promise<Tag> {
        const [tag] = await this.db
            .insert(tags)
            .values({ ownerId: this.ownerId, name, color, normalizedName: normalizeTag(name) })
            .onConflictDoNothing({ target: [tags.ownerId, tags.normalizedName] })
            .returning(tagColumns);
        if (!tag) this.duplicate();
        return tag;
    }

    async update(id: number, { name, color }: Partial<Omit<Tag, 'id'>>): Promise<Tag> {
        const normalizedName = name === undefined ? undefined : normalizeTag(name);
        const equivalent = this.db
            .select({ id: tags.id })
            .from(tags)
            .where(
                and(this.scope(), eq(tags.normalizedName, normalizedName ?? ''), ne(tags.id, id)),
            );
        const [tag] = await this.db
            .update(tags)
            .set({ name, color, normalizedName })
            .where(
                and(
                    this.scope(),
                    eq(tags.id, id),
                    normalizedName === undefined ? undefined : notExists(equivalent),
                ),
            )
            .returning(tagColumns);
        if (tag) return tag;
        const [existing] = await this.db
            .select({ id: tags.id })
            .from(tags)
            .where(and(this.scope(), eq(tags.id, id)));
        if (!existing) throw AppException.resourceNotFound();
        return this.duplicate();
    }

    async delete(id: number) {
        const [tag] = await this.db
            .delete(tags)
            .where(and(this.scope(), eq(tags.id, id)))
            .returning({ id: tags.id });
        if (!tag) throw AppException.resourceNotFound();
    }

    private scope() {
        return eq(tags.ownerId, this.ownerId);
    }

    private duplicate(): never {
        throw new AppException('A tag with this name already exists', 409, undefined, {
            code: 'TAG_NAME_CONFLICT',
        });
    }
}
