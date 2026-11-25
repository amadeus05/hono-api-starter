import type { MiddlewareHandler } from 'hono';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../../../env';
import { users } from '../../../database/schema/users';
import { verifyToken } from '../../../infrastructure/auth/jwt';
import { RoleService } from '../../../infrastructure/authorization/RoleService';

export const jwtAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
    const token = /^Bearer (\S+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
    const unauthorized = () =>
        c.json({ code: 'UNAUTHORIZED', message: 'Authentication required' }, 401);
    if (!token) return unauthorized();

    const container = c.get('container');
    const id = await verifyToken(token, container.config.JWT_SECRET).catch(() => null);
    if (id === null) return unauthorized();

    const user = container.config.RBAC_ENABLED
        ? await container.resolve(RoleService).findPrincipal(id)
        : (
              await container.db
                  .select({ id: users.id })
                  .from(users)
                  .where(eq(users.id, id))
                  .limit(1)
          )[0];
    if (!user) return unauthorized();

    c.set('user', user);
    await next();
};
