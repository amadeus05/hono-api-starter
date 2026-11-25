import type { PolicyUser } from '../../../core/BasePolicy';
import type { Container } from '../../../core/container';
import type { Media } from '../../../database/schema/media';
import { UserService } from '../../Services/UserService';
import { UserPolicy } from './UserPolicy';

export class MediaPolicy {
    constructor(private readonly container: Container) {}

    async allows(action: 'show' | 'update', actor: PolicyUser, item: Media) {
        if (item.modelType === null && item.modelId === null) {
            return item.customProperties.uploaderId === actor.id;
        }
        if (item.modelType !== 'users' || item.modelId === null) return false;
        const owner = await this.container
            .resolve(UserService)
            .show(item.modelId, { withRelations: false });
        return new UserPolicy()[action](actor, owner);
    }
}
