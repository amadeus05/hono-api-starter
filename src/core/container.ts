import type { AnySqliteDatabase } from './BaseCrudService';
import type { Config } from '../config';
import { EncryptionService } from './security/crypto';

export class Container {
    private readonly services = new Map<Function, unknown>();
    private encryptionService?: EncryptionService;

    constructor(
        readonly db: AnySqliteDatabase,
        readonly config: Config,
    ) {}

    get encryption() {
        const key = this.config.ENCRYPTION_KEY;
        if (!key) throw new Error('ENCRYPTION_KEY is required when storing encrypted secrets');
        return (this.encryptionService ??= new EncryptionService(key));
    }

    resolve<T>(Service: new (container: Container) => T): T {
        if (!this.services.has(Service)) this.services.set(Service, new Service(this));
        return this.services.get(Service) as T;
    }
}
