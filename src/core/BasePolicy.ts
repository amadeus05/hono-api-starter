export type PolicyUser = {
    id: number;
    role?: string;
    permissions?: readonly string[];
};

export abstract class BasePolicy<TEntity = any> {
    index(_user: PolicyUser): boolean {
        return false;
    }
    show(_user: PolicyUser, _entity?: TEntity): boolean {
        return false;
    }
    store(_user: PolicyUser): boolean {
        return false;
    }
    update(_user: PolicyUser, _entity?: TEntity): boolean {
        return false;
    }
    delete(_user: PolicyUser, _entity?: TEntity): boolean {
        return false;
    }
}
