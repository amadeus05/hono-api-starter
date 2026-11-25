import { eq, like, type SQL } from 'drizzle-orm';
import { BaseCrudService } from '../../core/BaseCrudService';
import type { Container } from '../../core/container';
import { AppException } from '../../core/AppException';
import { runLoaders } from '../../core/loaders/DetailLoader';
import { MediaLoader } from '../Loaders/MediaLoader';
import type { Media } from '../../database/schema/media';
import { users, type NewUser, type User } from '../../database/schema/users';
import { MediaService } from './MediaService';
import type { UpdateUserDto } from '../Http/Requests/UserRequests';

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

    async details(entity: User) {
        const [user] = await this.loadDetails([entity]);
        return user;
    }

    async updateProfile(entity: User, { name, mediaId }: UpdateUserDto, uploaderId: number) {
        if (mediaId === undefined && (name === undefined || name === entity.name)) {
            return this.details(entity);
        }

        const media = this.container.resolve(MediaService);
        const result = await this.db.transaction(async (db) => {
            const [user] = await db
                .update(users)
                .set({ name, updatedAt: new Date() })
                .where(eq(users.id, entity.id))
                .returning();
            if (!user) throw AppException.notFound('User not found');

            const removed =
                mediaId === undefined
                    ? []
                    : await media.syncSingle(
                          db,
                          { modelType: 'users', modelId: user.id, collectionName: 'avatar' },
                          mediaId,
                          uploaderId,
                      );
            return { user, removed };
        });

        await media.removeFiles(result.removed);
        return this.details(result.user);
    }

    override async delete(id: number): Promise<void> {
        const media = this.container.resolve(MediaService);
        const removed = await this.db.transaction(async (db) => {
            await db.delete(users).where(eq(users.id, id));
            return media.clearModel(db, 'users', id);
        });
        await media.removeFiles(removed);
    }
}
