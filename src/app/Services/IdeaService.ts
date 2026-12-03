import { and, eq, exists, inArray, sql } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import { BaseCrudService, type AnySqliteDatabase } from '../../core/BaseCrudService';
import { ideas, type Idea } from '../../database/schema/ideas';
import { ideaTags, tags, type Tag } from '../../database/schema/tags';
import type { CreateIdeaDto, IdeaQuery } from '../Http/Requests/IdeaRequests';
import { normalizeTag, tagColumns } from './TagService';

export type IdeaWithTags = Idea & { tags: Tag[] };

export class IdeaService extends BaseCrudService<typeof ideas, Idea, CreateIdeaDto, IdeaWithTags> {
    constructor(
        db: AnySqliteDatabase,
        private readonly ownerId: number,
    ) {
        super(db, ideas);
    }

    protected override scope() {
        return eq(ideas.ownerId, this.ownerId);
    }

    protected override buildFilters({ status, search, tagId }: Partial<IdeaQuery>) {
        const filters = [];
        if (status) filters.push(eq(ideas.status, status));
        if (tagId) {
            filters.push(
                exists(
                    this.tagQuery().where(and(eq(ideaTags.ideaId, ideas.id), eq(tags.id, tagId))),
                ),
            );
        }
        if (search) {
            const term = search.toLowerCase();
            const matchingTag = this.tagQuery().where(
                and(
                    eq(ideaTags.ideaId, ideas.id),
                    sql`instr(${tags.normalizedName}, ${normalizeTag(search)}) > 0`,
                ),
            );
            filters.push(
                sql`(instr(${ideas.titleSearch}, ${term}) > 0 or instr(${ideas.premiseSearch}, ${term}) > 0 or ${exists(matchingTag)})`,
            );
        }
        return filters;
    }

    private tagQuery() {
        return this.db
            .select({ ideaId: ideaTags.ideaId, ...tagColumns })
            .from(ideaTags)
            .innerJoin(tags, and(eq(tags.id, ideaTags.tagId), eq(tags.ownerId, this.ownerId)));
    }

    protected override async loadDetails(items: Idea[]): Promise<IdeaWithTags[]> {
        if (!items.length) return [];
        const tagged = await this.tagQuery()
            .where(
                inArray(
                    ideaTags.ideaId,
                    items.map(({ id }) => id),
                ),
            )
            .orderBy(tags.normalizedName);
        const byIdea = new Map(items.map(({ id }) => [id, [] as Tag[]]));
        for (const { ideaId, ...tag } of tagged) byIdea.get(ideaId)?.push(tag);
        return items.map((idea) => ({ ...idea, tags: byIdea.get(idea.id) ?? [] }));
    }

    async setTags(ideaId: number, tagIds: number[]) {
        const uniqueIds = [...new Set(tagIds)];
        await this.db.transaction(async (db) => {
            const [idea] = await db
                .select({ id: ideas.id })
                .from(ideas)
                .where(this.whereForId(ideaId));
            if (!idea) throw AppException.resourceNotFound();
            if (uniqueIds.length) {
                const owned = await db
                    .select({ id: tags.id })
                    .from(tags)
                    .where(and(eq(tags.ownerId, this.ownerId), inArray(tags.id, uniqueIds)));
                if (owned.length !== uniqueIds.length) throw AppException.resourceNotFound();
            }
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
