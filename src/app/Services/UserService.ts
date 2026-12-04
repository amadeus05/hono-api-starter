import { and, eq, like, ne, type SQL } from 'drizzle-orm';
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

        const media = this.container.resolve(MediaService);
        const nameChanged =
            mediaId === undefined && name !== undefined ? ne(users.name, name) : undefined;
        const result = await this.db.transaction(async (db) => {
            const [user] = await db
                .update(users)
                .set({ name, updatedAt: new Date() })
                .where(and(this.whereForId(entity.id), nameChanged))
                .returning();
            if (!user) {
                if (nameChanged) return undefined;
                throw AppException.resourceNotFound();
            }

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

        if (!result) return this.show(entity.id);
        await media.removeFiles(result.removed);
        return this.details(result.user);
    }

    override async delete(entity: User): Promise<void> {
        const media = this.container.resolve(MediaService);
        const attachments = this.container.resolve(AttachmentService);
        const removed = await this.db.transaction(async (db) => {
            const ideaFiles = await attachments.clearForIdeas(db, entity.id);
            const [deleted] = await db
                .delete(users)
                .where(this.whereForId(entity.id))
                .returning({ id: users.id });
            if (!deleted) throw AppException.resourceNotFound();
            return { ideaFiles, userFiles: await media.clearModel(db, 'users', deleted.id) };
        });
        await Promise.all([
            attachments.removeFiles(removed.ideaFiles),
            media.removeFiles(removed.userFiles),
        ]);
    }
}
