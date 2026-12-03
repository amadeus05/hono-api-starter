import type { Context } from 'hono';
import type { AppEnv } from '../../../env';
import { BaseCrudController } from '../../../core/BaseCrudController';
import type { User } from '../../../database/schema/users';
import { UserService } from '../../Services/UserService';
import { UserPolicy } from '../Policies/UserPolicy';
import type { UpdateUserDto } from '../Requests/UserRequests';
import { UserResource } from '../Resources/UserResource';

export class UserController extends BaseCrudController<UserService> {
    protected readonly resource = UserResource;

    getService(c: Context<AppEnv>) {
        return this.container(c).resolve(UserService);
    }

    protected getPolicy() {
        return new UserPolicy();
    }

    me = async (c: Context<AppEnv>) => {
        const user = await this.getService(c).show(this.userId(c));
        return c.json(this.toResource(user, this.resourceContext(c)));
    };

    protected override updateEntity(c: Context<AppEnv>, service: UserService, entity: User) {
        return service.updateProfile(entity, this.validated<UpdateUserDto>(c), this.userId(c));
    }
}
