import { BaseResource } from '../../../core/BaseResource';
import type { UserWithDetails } from '../../Services/UserService';
import { MediaResource } from './MediaResource';

export class UserResource extends BaseResource<UserWithDetails> {
    toJSON() {
        const user = this.raw;
        return {
            id: user.id,
            name: user.name,
            email: this.when(this.currentUser?.id === user.id, user.email),
            avatar: this.whenLoaded(user.avatar, (avatar) =>
                new MediaResource(avatar, this.ctx).toJSON(),
            ),
            createdAt: this.formatDate(user.createdAt),
            updatedAt: this.formatDate(user.updatedAt),
        };
    }
}
