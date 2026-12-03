import { eq, sql } from 'drizzle-orm';
import { BaseCrudService, type AnySqliteDatabase } from '../../core/BaseCrudService';
import { ideas, type Idea } from '../../database/schema/ideas';
import type { CreateIdeaDto, IdeaQuery } from '../Http/Requests/IdeaRequests';

export class IdeaService extends BaseCrudService<typeof ideas, Idea, CreateIdeaDto> {
    constructor(
        db: AnySqliteDatabase,
        private readonly ownerId: number,
    ) {
        super(db, ideas);
    }

    protected override scope() {
        return eq(ideas.ownerId, this.ownerId);
    }

    protected override buildFilters({ status, search }: Partial<IdeaQuery>) {
        const filters = [];
        if (status) filters.push(eq(ideas.status, status));
        if (search) {
            const term = search.toLowerCase();
            filters.push(
                sql`(instr(${ideas.titleSearch}, ${term}) > 0 or instr(${ideas.premiseSearch}, ${term}) > 0)`,
            );
        }
        return filters;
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
