import { and, eq, exists, like, ne, sql, type SQL } from 'drizzle-orm';
import { BaseCrudService } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { AppException } from '../../core/AppException';
import { runLoaders } from '../../core/loaders/DetailLoader';
import { MediaLoader } from '../Loaders/MediaLoader';
import type { Media } from '../../database/schema/media';
import { users, type NewUser, type User } from '../../database/schema/users';
import { MediaService } from './MediaService';
import { AttachmentService } from './AttachmentService';
import type { UpdateUserDto } from '../Http/Requests/UserRequests';
import { assertWrite, atomicWrite } from '../../database/atomicWrite';

export type UserWithDetails = User & { avatar?: Media | null };

export class UserService extends BaseCrudService<typeof users, User, NewUser, UserWithDetails> {
    constructor(protected container: Container) {
        super(container.db, users);
    }

    protected override buildFilters(params: Record<string, any>): SQL[] {
        const filters: SQL[] = [];
        const search = typeof params.search === 'string' ? params.search.trim().slice(0, 100) : '';
        if (search) {
            filters.push(like(this.table.name, `%${search}%`));
        }

        const name = typeof params.name === 'string' ? params.name.trim() : '';
        if (name) {
            filters.push(eq(this.table.name, name));
        }

        return filters;
    }

    protected override async loadDetails(entities: User[]): Promise<UserWithDetails[]> {
        const items: UserWithDetails[] = entities;
        await runLoaders(items, [
            new MediaLoader<UserWithDetails>(this.db, 'users', 'avatar', (user, files) => {
                user.avatar = files[0] ?? null;
            }),
        ]);
        return items;
    }

    async updateProfile(entity: User, { name, mediaId }: UpdateUserDto, uploaderId: number) {
        if (mediaId === undefined && name === undefined) return this.show(entity.id);

        const where = this.whereForId(entity.id);
        const nameChanged =
            mediaId === undefined && name !== undefined ? ne(users.name, name) : undefined;
        const update = this.db
            .update(users)
            .set({ name, updatedAt: new Date() })
            .where(and(where, nameChanged))
            .returning();
        if (mediaId === undefined) {
            const [user] = await update;
            return user ? this.details(user) : this.show(entity.id);
        }

        const media = this.container.resolve(MediaService);
        const target = { modelType: 'users', modelId: entity.id, collectionName: 'avatar' };
        const existsUser = exists(this.db.select({ id: users.id }).from(users).where(where));
        const { allowed, updates, remove } = media.planSync(
            target,
            mediaId === null ? [] : [mediaId],
            uploaderId,
        );
        const result = await atomicWrite(
            this.db,
            [assertWrite(this.db, sql`${existsUser} and ${allowed}`), update, ...updates, remove],
            media.notAttachable,
        ).catch(async (error: unknown) => {
            if (error instanceof AppException && error.detail?.code === 'MEDIA_NOT_ATTACHABLE') {
                await this.findOrFail(entity.id);
            }
            throw error;
        });
        const user = result[1][0];
        const removed = result[result.length - 1] as { fileName: string }[];
        await media.removeFiles(removed.map(({ fileName }) => fileName));
        return this.details(user);
    }

    override async delete(entity: User): Promise<void> {
        const media = this.container.resolve(MediaService);
        const attachments = this.container.resolve(AttachmentService);
        const target = this.db
            .select({ id: users.id })
            .from(users)
            .where(this.whereForId(entity.id));
        const [, ideaFiles, userFiles] = await atomicWrite(
            this.db,
            [
                assertWrite(this.db, exists(target)),
                attachments.clearForIdeas(this.db, entity.id),
                media.clearModel(this.db, 'users', entity.id),
                this.db.delete(users).where(this.whereForId(entity.id)),
            ],
            AppException.resourceNotFound,
        );
        await Promise.all([
            attachments.removeFiles(ideaFiles),
            media.removeFiles(userFiles.map(({ fileName }) => fileName)),
        ]);
    }
}
