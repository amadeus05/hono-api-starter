import { eq } from 'drizzle-orm';
import type { Container } from '../../core/container';
import { roles } from '../../database/schema/roles';
import { userRoles } from '../../database/schema/user_roles';
import { users } from '../../database/schema/users';
import { AppException } from '../../core/AppException';

export const userPermissions = {
    index: 'users.index',
    show: 'users.show',
    update: 'users.update',
    delete: 'users.delete',
} as const;

export class RoleService {
    constructor(private readonly container: Container) {}

    async findPrincipal(userId: number) {
        const [user] = await this.container.db
            .select({ id: users.id, role: roles.name, permissions: roles.permissions })
            .from(users)
            .leftJoin(userRoles, eq(userRoles.userId, users.id))
            .leftJoin(roles, eq(roles.id, userRoles.roleId))
            .where(eq(users.id, userId))
            .limit(1);
        if (!user) return undefined;
        return {
            id: user.id,
            role: user.role ?? undefined,
            permissions: user.permissions ?? undefined,
        };
    }

    async grantAdmin(userId: number) {
        const [user] = await this.container.db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
        if (!user) throw new AppException('User not found', 404);

        const [role] = await this.container.db
            .insert(roles)
            .values({ name: 'admin', permissions: Object.values(userPermissions) })
            .onConflictDoUpdate({
                target: roles.name,
                set: { permissions: Object.values(userPermissions) },
            })
            .returning({ id: roles.id });
        await this.container.db
            .insert(userRoles)
            .values({ userId, roleId: role.id })
            .onConflictDoUpdate({ target: userRoles.userId, set: { roleId: role.id } });
    }
}
