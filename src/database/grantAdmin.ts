import { readConfig } from '../config';
import { Container } from '../core/container';
import { RoleService } from '../infrastructure/authorization/RoleService';
import { openConfiguredDatabase } from '../infrastructure/storage/database';

const userId = Number(process.argv[2]);
if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error('Provide a positive user ID');

const config = readConfig(process.env);
if (!config.RBAC_ENABLED) throw new Error('Enable RBAC_ENABLED before granting roles');
const database = await openConfiguredDatabase(config);
try {
    await new Container(database.db, config).resolve(RoleService).grantAdmin(userId);
    console.info(`Admin role assigned to user ${userId}`);
} finally {
    database.close();
}
