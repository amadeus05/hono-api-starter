import { and, eq, exists, inArray, sql, type SQL } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import { BaseCrudService, type AnySqliteDatabase } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { ideas, ideaTitleVariants, type Idea } from '../../database/schema/ideas';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import type { FieldValue } from '../../database/schema/customFields';
import { attachmentTags, ideaTags, tags, type Tag } from '../../database/schema/tags';
import type { CreateIdeaDto, IdeaQuery } from '../Http/Requests/IdeaRequests';
import { normalizeTag, tagColumns, TagService } from './TagService';
import { FieldValueService } from './FieldValueService';
import { AttachmentService } from './AttachmentService';

export type IdeaWithDetails = Idea & {
    titleVariants: string[];
    tags: Tag[];
    fields: Record<number, FieldValue>;
};

const titleKey = (title: string) => title.trim().normalize('NFKC').toLowerCase();

export class IdeaService extends BaseCrudService<
    typeof ideas,
    Idea,
    CreateIdeaDto,
    IdeaWithDetails
> {
    constructor(
        private readonly container: Container,
        private readonly ownerId: number,
    ) {
        super(container.db, ideas);
    }

    protected override scope() {
        return eq(ideas.ownerId, this.ownerId);
    }

    override async delete(idea: Idea) {
        const attachments = this.container.resolve(AttachmentService);
        const removed = await this.db.transaction(async (db) => {
            const files = await attachments.clearForIdeas(db, this.ownerId, idea.id);
            const [deleted] = await db
                .delete(ideas)
                .where(this.whereForId(idea.id))
                .returning({ id: ideas.id });
            if (!deleted) throw AppException.resourceNotFound();
            return files;
        });
        await attachments.removeFiles(removed);
    }

    override async index(params: Partial<IdeaQuery>) {
        const scope = params.fieldScope ?? 'idea';
        const fieldFilter = await new FieldValueService(this.db, this.ownerId, scope).filter(
            params,
            scope === 'attachment' ? ideaAttachments.id : ideas.id,
        );
        return super.index({ ...params, fieldFilter });
    }

    protected override buildFilters({
        status,
        search,
        tagId,
        tagScope,
        fieldScope,
        fieldFilter,
    }: Partial<IdeaQuery> & { fieldFilter?: SQL }) {
        const filters = [];
        if (fieldFilter && fieldScope !== 'attachment') filters.push(fieldFilter);
        if (status) filters.push(eq(ideas.status, status));
        if (tagId && tagScope !== 'attachment') {
            filters.push(
                exists(
                    this.tagQuery().where(and(eq(ideaTags.ideaId, ideas.id), eq(tags.id, tagId))),
                ),
            );
        }
        const attachmentField = fieldScope === 'attachment' ? fieldFilter : undefined;
        const attachmentTag =
            tagId && tagScope === 'attachment'
                ? exists(this.attachmentTagQuery(eq(tags.id, tagId)))
                : undefined;
        if (attachmentField || attachmentTag) {
            filters.push(exists(this.attachmentQuery(attachmentTag, attachmentField)));
        }
        if (search) {
            const term = search.toLowerCase();
            const matchingTitle = this.db
                .select({ id: ideaTitleVariants.id })
                .from(ideaTitleVariants)
                .where(
                    and(
                        eq(ideaTitleVariants.ideaId, ideas.id),
                        sql`instr(${ideaTitleVariants.normalizedTitle}, ${titleKey(search)}) > 0`,
                    ),
                );
            const matchingTag = this.tagQuery().where(
                and(
                    eq(ideaTags.ideaId, ideas.id),
                    sql`instr(${tags.normalizedName}, ${normalizeTag(search)}) > 0`,
                ),
            );
            const matchingMaterial = this.attachmentQuery(
                exists(
                    this.attachmentTagQuery(
                        sql`instr(${tags.normalizedName}, ${normalizeTag(search)}) > 0`,
                    ),
                ),
            );
            filters.push(
                sql`(instr(${ideas.titleSearch}, ${term}) > 0 or ${exists(matchingTitle)} or instr(${ideas.premiseSearch}, ${term}) > 0 or ${exists(matchingTag)} or ${exists(matchingMaterial)})`,
            );
        }
        return filters;
    }

    private attachmentQuery(...filters: (SQL | undefined)[]) {
        return this.db
            .select({ id: ideaAttachments.id })
            .from(ideaAttachments)
            .where(and(eq(ideaAttachments.ideaId, ideas.id), ...filters));
    }

    private attachmentTagQuery(filter: SQL) {
        return this.db
            .select({ id: attachmentTags.tagId })
            .from(attachmentTags)
            .innerJoin(tags, and(eq(tags.id, attachmentTags.tagId), eq(tags.ownerId, this.ownerId)))
            .where(and(eq(attachmentTags.attachmentId, ideaAttachments.id), filter));
    }

    private tagQuery() {
        return this.db
            .select({ ideaId: ideaTags.ideaId, ...tagColumns })
            .from(ideaTags)
            .innerJoin(tags, and(eq(tags.id, ideaTags.tagId), eq(tags.ownerId, this.ownerId)));
    }

    protected override async loadDetails(items: Idea[]): Promise<IdeaWithDetails[]> {
        if (!items.length) return [];
        const ids = items.map(({ id }) => id);
        const [tagged, fieldValues, titles] = await Promise.all([
            this.tagQuery().where(inArray(ideaTags.ideaId, ids)).orderBy(tags.normalizedName),
            new FieldValueService(this.db, this.ownerId).list(ids),
            this.db
                .select({ ideaId: ideaTitleVariants.ideaId, title: ideaTitleVariants.title })
                .from(ideaTitleVariants)
                .where(inArray(ideaTitleVariants.ideaId, ids))
                .orderBy(ideaTitleVariants.id),
        ]);
        const byIdea = new Map(items.map(({ id }) => [id, [] as Tag[]]));
        for (const { ideaId, ...tag } of tagged) byIdea.get(ideaId)?.push(tag);
        const titlesByIdea = new Map(items.map(({ id }) => [id, [] as string[]]));
        for (const { ideaId, title } of titles) titlesByIdea.get(ideaId)?.push(title);
        return items.map((idea) => ({
            ...idea,
            titleVariants: titlesByIdea.get(idea.id) ?? [],
            tags: byIdea.get(idea.id) ?? [],
            fields: fieldValues.get(idea.id) ?? {},
        }));
    }

    async setTags(ideaId: number, tagIds: number[]) {
        const uniqueIds = [...new Set(tagIds)];
        await this.db.transaction(async (db) => {
            const [idea] = await db
                .select({ id: ideas.id })
                .from(ideas)
                .where(this.whereForId(ideaId));
            if (!idea) throw AppException.resourceNotFound();
            await new TagService(db, this.ownerId).requireOwned(uniqueIds);
            await db.delete(ideaTags).where(eq(ideaTags.ideaId, ideaId));
            if (uniqueIds.length)
                await db.insert(ideaTags).values(uniqueIds.map((tagId) => ({ ideaId, tagId })));
        });
        return this.show(ideaId);
    }

    protected override buildOrderBy(params: Partial<IdeaQuery>) {
        const orderBy = super.buildOrderBy({
            ...params,
            sort_by: params.sort_by === 'workingTitle' ? 'titleSearch' : params.sort_by,
        });
        return sql`${orderBy}, ${ideas.id} desc`;
    }

    private async writeTitles(
        db: AnySqliteDatabase,
        ideaId: number,
        primary: string,
        titles: string[],
    ) {
        const seen = new Set([titleKey(primary)]);
        const rows = [];
        for (const title of titles) {
            const normalizedTitle = titleKey(title);
            if (seen.has(normalizedTitle)) continue;
            seen.add(normalizedTitle);
            rows.push({ ideaId, title, normalizedTitle });
        }
        await db.delete(ideaTitleVariants).where(eq(ideaTitleVariants.ideaId, ideaId));
        if (rows.length) await db.insert(ideaTitleVariants).values(rows);
    }

    override async store({ titleVariants, ...dto }: CreateIdeaDto) {
        const values = {
            ...dto,
            ownerId: this.ownerId,
            titleSearch: dto.workingTitle.toLowerCase(),
            premiseSearch: dto.premise?.toLowerCase(),
        };
        const [created] = titleVariants?.length
            ? await this.db.transaction(async (db) => {
                  const inserted = await db.insert(ideas).values(values).returning();
                  await this.writeTitles(db, inserted[0].id, dto.workingTitle, titleVariants);
                  return inserted;
              })
            : await this.db.insert(ideas).values(values).returning();
        return this.details(created);
    }

    override async update(idea: Idea, { titleVariants, ...dto }: Partial<CreateIdeaDto>) {
        if (titleVariants === undefined && Object.keys(dto).length === 0) return this.show(idea.id);
        const changes = {
            ...dto,
            titleSearch: dto.workingTitle?.toLowerCase(),
            premiseSearch: dto.premise?.toLowerCase(),
            updatedAt: new Date(),
        };
        if (dto.workingTitle === undefined && titleVariants === undefined) {
            return super.update(idea, changes);
        }
        const where = this.whereForId(idea.id);
        await this.db.transaction(async (db) => {
            const [updated] = await db.update(ideas).set(changes).where(where).returning({
                workingTitle: ideas.workingTitle,
            });
            if (!updated) throw AppException.resourceNotFound();
            if (titleVariants !== undefined) {
                await this.writeTitles(db, idea.id, updated.workingTitle, titleVariants);
            } else {
                await db
                    .delete(ideaTitleVariants)
                    .where(
                        and(
                            eq(ideaTitleVariants.ideaId, idea.id),
                            eq(ideaTitleVariants.normalizedTitle, titleKey(updated.workingTitle)),
                        ),
                    );
            }
        });
        return this.show(idea.id);
    }
}
