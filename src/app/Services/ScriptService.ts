import { and, desc, eq, exists, inArray, sql, type SQL } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { scriptVariants, scriptVersions, type ScriptVariant } from '../../database/schema/ideas';
import { scriptTags, tags } from '../../database/schema/tags';
import { TagService, tagColumns } from './TagService';
import { assertWrite, atomicWrite } from '../../database/atomicWrite';
import type {
    CreateScriptDto,
    SaveVersionDto,
    UpdateScriptDto,
} from '../Http/Requests/IdeaRequests';

export class ScriptService {
    constructor(private readonly container: Container) {}

    async list(ideaId: number) {
        return this.container.db
            .select()
            .from(scriptVariants)
            .where(eq(scriptVariants.ideaId, ideaId))
            .orderBy(scriptVariants.id);
    }

    async create(ideaId: number, dto: CreateScriptDto) {
        const [created] = await this.container.db
            .insert(scriptVariants)
            .values({ ...dto, ideaId })
            .returning();
        return created;
    }

    async show(ideaId: number, variantId: number, ownerId: number) {
        const db = this.container.db;
        const script = await this.findVariant(db, ideaId, variantId);
        return { ...script, tags: await this.listTags(db, variantId, ownerId) };
    }

    private listTags(db: AnySqliteDatabase, variantId: number, ownerId: number) {
        return db
            .select(tagColumns)
            .from(scriptTags)
            .innerJoin(tags, and(eq(tags.id, scriptTags.tagId), eq(tags.ownerId, ownerId)))
            .where(eq(scriptTags.variantId, variantId))
            .orderBy(tags.normalizedName);
    }

    async setTags(ideaId: number, variantId: number, ownerId: number, tagIds: number[]) {
        const unique = [...new Set(tagIds)];
        const db = this.container.db;
        const target = db
            .select({ id: scriptVariants.id })
            .from(scriptVariants)
            .where(this.variantScope(ideaId, variantId));
        const tagsOwned = new TagService(db, ownerId).allOwned(unique);
        await atomicWrite(
            db,
            [
                assertWrite(db, sql`${exists(target)} and ${tagsOwned}`),
                db.delete(scriptTags).where(eq(scriptTags.variantId, variantId)),
                ...(unique.length
                    ? [db.insert(scriptTags).values(unique.map((tagId) => ({ variantId, tagId })))]
                    : []),
            ],
            AppException.resourceNotFound,
        );
        return this.listTags(db, variantId, ownerId);
    }

    async update(ideaId: number, variantId: number, { revision, ...changes }: UpdateScriptDto) {
        return this.updateAtRevision(this.container.db, ideaId, variantId, revision, changes);
    }

    async rename(ideaId: number, variantId: number, label: string) {
        const [updated] = await this.container.db
            .update(scriptVariants)
            .set({ label, updatedAt: new Date() })
            .where(this.variantScope(ideaId, variantId))
            .returning({ id: scriptVariants.id, label: scriptVariants.label });
        if (!updated) throw AppException.resourceNotFound();
        return updated;
    }

    async delete(ideaId: number, variantId: number) {
        const [removed] = await this.container.db
            .delete(scriptVariants)
            .where(this.variantScope(ideaId, variantId))
            .returning({ id: scriptVariants.id });
        if (!removed) throw AppException.resourceNotFound();
    }

    async listVersions(ideaId: number, variantId: number) {
        const db = this.container.db;
        await this.findVariant(db, ideaId, variantId);
        return db
            .select({
                id: scriptVersions.id,
                variantId: scriptVersions.variantId,
                label: scriptVersions.label,
                sourceRevision: scriptVersions.sourceRevision,
                createdAt: scriptVersions.createdAt,
            })
            .from(scriptVersions)
            .where(eq(scriptVersions.variantId, variantId))
            .orderBy(desc(scriptVersions.id));
    }

    async showVersion(ideaId: number, variantId: number, versionId: number) {
        const db = this.container.db;
        await this.findVariant(db, ideaId, variantId);
        return this.findVersion(db, variantId, versionId);
    }

    async renameVersion(ideaId: number, variantId: number, versionId: number, label: string) {
        const [updated] = await this.container.db
            .update(scriptVersions)
            .set({ label })
            .where(this.versionScope(ideaId, variantId, versionId))
            .returning({ id: scriptVersions.id, label: scriptVersions.label });
        if (!updated) throw AppException.resourceNotFound();
        return updated;
    }

    async deleteVersion(ideaId: number, variantId: number, versionId: number) {
        const [removed] = await this.container.db
            .delete(scriptVersions)
            .where(this.versionScope(ideaId, variantId, versionId))
            .returning({ id: scriptVersions.id });
        if (!removed) throw AppException.resourceNotFound();
    }

    async saveVersion(ideaId: number, variantId: number, { label, revision }: SaveVersionDto) {
        const where = and(
            this.variantScope(ideaId, variantId),
            eq(scriptVariants.revision, revision),
        );
        const [snapshot] = await this.snapshotInsert(label, where).returning();
        if (snapshot) return snapshot;

        this.checkRevision(revision, await this.findVariant(this.container.db, ideaId, variantId));
        throw AppException.resourceNotFound();
    }

    async restore(ideaId: number, variantId: number, versionId: number, revision: number) {
        const selectedVersion = this.container.db
            .select({ body: scriptVersions.body })
            .from(scriptVersions)
            .where(and(eq(scriptVersions.id, versionId), eq(scriptVersions.variantId, variantId)));
        const where = and(
            this.variantScope(ideaId, variantId),
            eq(scriptVariants.revision, revision),
            exists(selectedVersion),
        );
        // Both statements use the same guard. A stale revision must not add a history entry.
        const [, [updated]] = await this.container.db.batch([
            this.snapshotInsert('Before restore', where),
            this.container.db
                .update(scriptVariants)
                .set({
                    draftText: sql`(${selectedVersion.getSQL()})`,
                    revision: sql`${scriptVariants.revision} + 1`,
                    updatedAt: new Date(),
                })
                .where(where)
                .returning(),
        ]);
        if (updated) return updated;

        const current = await this.findVariant(this.container.db, ideaId, variantId);
        await this.findVersion(this.container.db, variantId, versionId);
        this.checkRevision(revision, current);
        throw AppException.resourceNotFound();
    }

    private variantScope(ideaId: number, variantId: number) {
        return and(eq(scriptVariants.id, variantId), eq(scriptVariants.ideaId, ideaId));
    }

    private versionScope(ideaId: number, variantId: number, versionId: number) {
        const scripts = this.container.db
            .select({ id: scriptVariants.id })
            .from(scriptVariants)
            .where(this.variantScope(ideaId, variantId));
        return and(eq(scriptVersions.id, versionId), inArray(scriptVersions.variantId, scripts));
    }

    private async findVariant(db: AnySqliteDatabase, ideaId: number, variantId: number) {
        const [variant] = await db
            .select()
            .from(scriptVariants)
            .where(this.variantScope(ideaId, variantId));
        if (!variant) throw AppException.resourceNotFound();
        return variant;
    }

    private async findVersion(db: AnySqliteDatabase, variantId: number, versionId: number) {
        const [version] = await db
            .select()
            .from(scriptVersions)
            .where(and(eq(scriptVersions.variantId, variantId), eq(scriptVersions.id, versionId)));
        if (!version) throw AppException.resourceNotFound();
        return version;
    }

    private checkRevision(expected: number, current: ScriptVariant) {
        if (current.revision !== expected) {
            throw new AppException('The script has changed since it was opened', 409, undefined, {
                code: 'REVISION_CONFLICT',
                params: { currentRevision: current.revision },
            });
        }
    }

    private async updateAtRevision(
        db: AnySqliteDatabase,
        ideaId: number,
        variantId: number,
        revision: number,
        changes: Pick<UpdateScriptDto, 'label' | 'draftText'>,
    ) {
        const [updated] = await db
            .update(scriptVariants)
            .set({
                ...changes,
                revision: sql`${scriptVariants.revision} + 1`,
                updatedAt: new Date(),
            })
            .where(and(this.variantScope(ideaId, variantId), eq(scriptVariants.revision, revision)))
            .returning();
        if (updated) return updated;

        const current = await this.findVariant(db, ideaId, variantId);
        this.checkRevision(revision, current);
        throw AppException.resourceNotFound();
    }

    private snapshotInsert(label: string, where: SQL | undefined) {
        const source = this.container.db
            .select({
                id: sql<number>`null`.as('id'),
                variantId: scriptVariants.id,
                label: sql<string>`${label}`.as('label'),
                body: scriptVariants.draftText,
                sourceRevision: scriptVariants.revision,
                createdAt: sql<number>`${Date.now()}`.as('created_at'),
            })
            .from(scriptVariants)
            .where(where);
        return this.container.db.insert(scriptVersions).select(source);
    }
}
