import { and, eq, exists, inArray, sql, type SQL } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import { BaseCrudService } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { ideas, type Idea } from '../../database/schema/ideas';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import type { FieldValue } from '../../database/schema/customFields';
import { attachmentTags, ideaTags, tags, type Tag } from '../../database/schema/tags';
import type { CreateIdeaDto, IdeaQuery } from '../Http/Requests/IdeaRequests';
import { normalizeTag, tagColumns, TagService } from './TagService';
import { FieldValueService } from './FieldValueService';
import { AttachmentService } from './AttachmentService';
import { MediaService } from './MediaService';

export type IdeaWithDetails = Idea & { tags: Tag[]; fields: Record<number, FieldValue> };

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
        await this.container.resolve(MediaService).removeFiles(removed);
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
                sql`(instr(${ideas.titleSearch}, ${term}) > 0 or instr(${ideas.premiseSearch}, ${term}) > 0 or ${exists(matchingTag)} or ${exists(matchingMaterial)})`,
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
        const [tagged, fieldValues] = await Promise.all([
            this.tagQuery().where(inArray(ideaTags.ideaId, ids)).orderBy(tags.normalizedName),
            new FieldValueService(this.db, this.ownerId).list(ids),
        ]);
        const byIdea = new Map(items.map(({ id }) => [id, [] as Tag[]]));
        for (const { ideaId, ...tag } of tagged) byIdea.get(ideaId)?.push(tag);
        return items.map((idea) => ({
            ...idea,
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

    override async store(dto: CreateIdeaDto) {
        const [created] = await this.db
            .insert(ideas)
            .values({
                ...dto,
                ownerId: this.ownerId,
                titleSearch: dto.workingTitle.toLowerCase(),
                premiseSearch: dto.premise?.toLowerCase(),
            })
            .returning();
        return this.details(created);
    }

    override async update(idea: Idea, dto: Partial<CreateIdeaDto>) {
        if (Object.keys(dto).length === 0) return this.show(idea.id);
        const changes = {
            ...dto,
            titleSearch: dto.workingTitle?.toLowerCase(),
            premiseSearch: dto.premise?.toLowerCase(),
            updatedAt: new Date(),
        };
        return super.update(idea, changes);
    }
}
