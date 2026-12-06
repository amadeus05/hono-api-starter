import { and, count, eq, exists, inArray, min, sql, type SQL } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import { BaseCrudService } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { ideas, ideaTitleVariants, scriptVariants, type Idea } from '../../database/schema/ideas';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import type { FieldValue } from '../../database/schema/customFields';
import { attachmentTags, ideaTags, scriptTags, tags, type Tag } from '../../database/schema/tags';
import type { CreateIdeaDto, IdeaQuery } from '../Http/Requests/IdeaRequests';
import { normalizeTag, tagColumns, TagService } from './TagService';
import { FieldValueService } from './FieldValueService';
import { AttachmentService } from './AttachmentService';
import { assertWrite, atomicWrite, idsIn } from '../../database/atomicWrite';

export type IdeaWithDetails = Idea & {
    titleVariants: string[];
    tags: Tag[];
    fields: Record<number, FieldValue>;
    matchedScript?: { id: number; label: string };
};

const titleKey = (title: string) => title.trim().normalize('NFKC').toLowerCase();
const fieldTargets = { idea: ideas.id, attachment: ideaAttachments.id, script: scriptVariants.id };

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

    async summary() {
        return this.db
            .select({ status: ideas.status, count: count() })
            .from(ideas)
            .where(this.scope())
            .groupBy(ideas.status);
    }

    override async delete(idea: Idea) {
        const attachments = this.container.resolve(AttachmentService);
        const [removed, [deleted]] = await this.db.batch([
            attachments.clearForIdeas(this.db, this.ownerId, idea.id),
            this.db.delete(ideas).where(this.whereForId(idea.id)).returning({ id: ideas.id }),
        ]);
        if (!deleted) throw AppException.resourceNotFound();
        await attachments.removeFiles(removed);
    }

    override async index(params: Partial<IdeaQuery>) {
        const scope = params.fieldScope ?? 'idea';
        const fieldFilter = await new FieldValueService(this.db, this.ownerId, scope).filter(
            params,
            fieldTargets[scope],
        );
        const scriptTag =
            params.tagId && params.tagScope === 'script'
                ? exists(this.scriptTagQuery(params.tagId))
                : undefined;
        const scriptFilter = and(scriptTag, scope === 'script' ? fieldFilter : undefined);
        const result = await super.index({ ...params, fieldFilter, scriptFilter });
        if (!scriptFilter || !result.data.length) return result;

        const matches = await this.findMatchingScripts(
            result.data.map(({ id }) => id),
            scriptFilter,
        );
        return {
            ...result,
            data: result.data.map((idea) => ({ ...idea, matchedScript: matches.get(idea.id) })),
        };
    }

    protected override buildFilters({
        status,
        search,
        tagId,
        tagScope,
        fieldScope,
        fieldFilter,
        scriptFilter,
    }: Partial<IdeaQuery> & { fieldFilter?: SQL; scriptFilter?: SQL }) {
        const filters = [];
        if (fieldFilter && (fieldScope ?? 'idea') === 'idea') filters.push(fieldFilter);
        if (status) filters.push(eq(ideas.status, status));
        if (tagId && (tagScope ?? 'idea') === 'idea') {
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
        if (scriptFilter) {
            const matchingScript = this.db
                .select({ id: scriptVariants.id })
                .from(scriptVariants)
                .where(and(eq(scriptVariants.ideaId, ideas.id), scriptFilter));
            filters.push(exists(matchingScript));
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

    private scriptTagQuery(tagId: number) {
        return this.db
            .select({ id: scriptTags.tagId })
            .from(scriptTags)
            .innerJoin(tags, and(eq(tags.id, scriptTags.tagId), eq(tags.ownerId, this.ownerId)))
            .where(and(eq(scriptTags.variantId, scriptVariants.id), eq(tags.id, tagId)));
    }

    private async findMatchingScripts(ideaIds: number[], scriptFilter: SQL) {
        const firstMatches = this.db
            .select({ id: min(scriptVariants.id) })
            .from(scriptVariants)
            .where(and(idsIn(scriptVariants.ideaId, ideaIds), scriptFilter))
            .groupBy(scriptVariants.ideaId);
        const matches = await this.db
            .select({
                ideaId: scriptVariants.ideaId,
                id: scriptVariants.id,
                label: scriptVariants.label,
            })
            .from(scriptVariants)
            .where(inArray(scriptVariants.id, firstMatches));
        return new Map(matches.map(({ ideaId, id, label }) => [ideaId, { id, label }]));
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
            this.tagQuery().where(idsIn(ideaTags.ideaId, ids)).orderBy(tags.normalizedName),
            new FieldValueService(this.db, this.ownerId).list(ids),
            this.db
                .select({ ideaId: ideaTitleVariants.ideaId, title: ideaTitleVariants.title })
                .from(ideaTitleVariants)
                .where(idsIn(ideaTitleVariants.ideaId, ids))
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
        const target = this.db.select({ id: ideas.id }).from(ideas).where(this.whereForId(ideaId));
        const tagsOwned = new TagService(this.db, this.ownerId).allOwned(uniqueIds);
        await atomicWrite(
            this.db,
            [
                assertWrite(this.db, sql`${exists(target)} and ${tagsOwned}`),
                this.db.delete(ideaTags).where(eq(ideaTags.ideaId, ideaId)),
                ...(uniqueIds.length
                    ? [
                          this.db
                              .insert(ideaTags)
                              .values(uniqueIds.map((tagId) => ({ ideaId, tagId }))),
                      ]
                    : []),
            ],
            AppException.resourceNotFound,
        );
        return this.show(ideaId);
    }

    protected override buildOrderBy(params: Partial<IdeaQuery>) {
        const orderBy = super.buildOrderBy({
            ...params,
            sort_by: params.sort_by === 'workingTitle' ? 'titleSearch' : params.sort_by,
        });
        return sql`${orderBy}, ${ideas.id} desc`;
    }

    private titleRows(primary: string, titles: string[]) {
        const seen = new Set([titleKey(primary)]);
        const rows = [];
        for (const title of titles) {
            const normalizedTitle = titleKey(title);
            if (seen.has(normalizedTitle)) continue;
            seen.add(normalizedTitle);
            rows.push({ title, normalizedTitle });
        }
        return rows;
    }

    private insertTitles(ideaId: number | SQL, rows: { title: string; normalizedTitle: string }[]) {
        // Materialize the parent ID before inserting titles, since those inserts also create rowids.
        return this.db.insert(ideaTitleVariants).select(sql`
            with parent as materialized (select ${ideaId} as id)
            select null, parent.id, json_extract(title.value, '$.title'),
                json_extract(title.value, '$.normalizedTitle')
            from parent cross join json_each(${JSON.stringify(rows)}) as title
            order by title.key
        `);
    }

    override async store({ titleVariants, ...dto }: CreateIdeaDto) {
        const insert = this.db
            .insert(ideas)
            .values({
                ...dto,
                ownerId: this.ownerId,
                titleSearch: dto.workingTitle.toLowerCase(),
                premiseSearch: dto.premise?.toLowerCase(),
            })
            .returning();
        const titles = this.titleRows(dto.workingTitle, titleVariants ?? []);
        if (!titles.length) {
            const [created] = await insert;
            return this.details(created);
        }
        const [[created]] = await this.db.batch([
            insert,
            this.insertTitles(sql`last_insert_rowid()`, titles),
        ]);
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

        const mainTitle = dto.workingTitle ?? idea.workingTitle;
        const where = this.whereForId(idea.id);
        const target = this.db
            .select({ id: ideas.id })
            .from(ideas)
            .where(
                and(
                    where,
                    dto.workingTitle === undefined
                        ? eq(ideas.workingTitle, idea.workingTitle)
                        : undefined,
                ),
            );
        const titles = titleVariants === undefined ? [] : this.titleRows(mainTitle, titleVariants);
        const removed = this.db
            .delete(ideaTitleVariants)
            .where(
                and(
                    eq(ideaTitleVariants.ideaId, idea.id),
                    titleVariants === undefined
                        ? eq(ideaTitleVariants.normalizedTitle, titleKey(mainTitle))
                        : undefined,
                ),
            );
        await atomicWrite(this.db, [
            assertWrite(this.db, exists(target)),
            this.db.update(ideas).set(changes).where(where),
            removed,
            ...(titles.length ? [this.insertTitles(idea.id, titles)] : []),
        ]);
        return this.show(idea.id);
    }
}
