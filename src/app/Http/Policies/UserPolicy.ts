import { BasePolicy, type PolicyUser } from '../../../core/BasePolicy';
import type { User } from '../../../database/schema/users';
import { userPermissions } from '../../../infrastructure/authorization/RoleService';

export class UserPolicy extends BasePolicy<User> {
    override index(user: PolicyUser) {
        return this.can(user, userPermissions.index);
    }

    override show(user: PolicyUser, entity?: User) {
        return user.id === entity?.id || this.can(user, userPermissions.show);
    }

    override update(user: PolicyUser, entity?: User) {
        return user.id === entity?.id || this.can(user, userPermissions.update);
    }

    override delete(user: PolicyUser, entity?: User) {
        return user.id === entity?.id || this.can(user, userPermissions.delete);
    }

    private can(user: PolicyUser, permission: string) {
        return user.permissions?.includes(permission) ?? false;
    }
}
