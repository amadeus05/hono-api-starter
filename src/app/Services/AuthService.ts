import { eq } from 'drizzle-orm';
import type { Container } from '../../core/container';
import { AppException } from '../../core/AppException';
import { users } from '../../database/schema/users';
import { hashPassword, verifyPassword } from '../../infrastructure/auth/password';
import { validateTelegramInitData } from '../../infrastructure/auth/telegram';
import type { LoginDto, RegisterDto } from '../Http/Requests/AuthRequests';

export class AuthService {
    constructor(private readonly container: Container) {}

    async register(dto: RegisterDto) {
        this.checkRegistration();
        const passwordHash = await hashPassword(dto.password);
        const [user] = await this.container.db
            .insert(users)
            .values({ name: dto.name, email: dto.email, passwordHash })
            .onConflictDoNothing({ target: users.email })
            .returning({ id: users.id });
        if (!user) {
            throw new AppException('Email already registered', 409, undefined, {
                code: 'EMAIL_ALREADY_REGISTERED',
            });
        }
        return user.id;
    }

    async login(dto: LoginDto) {
        const [user] = await this.container.db
            .select({ id: users.id, passwordHash: users.passwordHash })
            .from(users)
            .where(eq(users.email, dto.email))
            .limit(1);
        if (!(await verifyPassword(dto.password, user?.passwordHash)))
            throw this.invalidCredentials();
        return user.id;
    }

    async loginWithTelegram(initData: string) {
        const verified = await validateTelegramInitData(
            initData,
            this.container.config.TELEGRAM_BOT_TOKEN ?? '',
            300,
        );
        const telegram = verified?.user;
        if (
            !telegram ||
            !Number.isSafeInteger(telegram.id) ||
            telegram.id <= 0 ||
            typeof telegram.first_name !== 'string'
        ) {
            throw this.invalidCredentials();
        }

        const telegramId = String(telegram.id);
        const [existing] = await this.container.db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.telegramId, telegramId))
            .limit(1);
        if (existing) return existing.id;
        this.checkRegistration();

        const [created] = await this.container.db
            .insert(users)
            .values({
                telegramId,
                name: telegram.first_name.trim().slice(0, 100) || 'Telegram user',
            })
            .onConflictDoUpdate({ target: users.telegramId, set: { telegramId } })
            .returning({ id: users.id });
        return created.id;
    }

    async hasAccount(id: number) {
        const [account] = await this.container.db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, id))
            .limit(1);
        return Boolean(account);
    }

    private checkRegistration() {
        if (!this.container.config.REGISTRATION_ENABLED) {
            throw new AppException('Registration is disabled', 403, undefined, {
                code: 'REGISTRATION_DISABLED',
            });
        }
    }

    private invalidCredentials() {
        return new AppException('Invalid credentials', 401, undefined, {
            code: 'INVALID_CREDENTIALS',
        });
    }
}
