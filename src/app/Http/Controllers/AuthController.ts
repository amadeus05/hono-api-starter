import type { Context } from 'hono';
import type { AppEnv } from '../../../env';
import { BaseController } from '../../../core/BaseController';
import { AuthService } from '../../Services/AuthService';
import type { LoginDto, RegisterDto, TelegramLoginDto } from '../Requests/AuthRequests';

export class AuthController extends BaseController {
    register = async (c: Context<AppEnv>) => {
        const session = await this.container(c)
            .resolve(AuthService)
            .register(this.validated<RegisterDto>(c));
        c.header('Cache-Control', 'no-store');
        return c.json(session, 201);
    };

    login = async (c: Context<AppEnv>) => {
        const session = await this.container(c)
            .resolve(AuthService)
            .login(this.validated<LoginDto>(c));
        c.header('Cache-Control', 'no-store');
        return c.json(session);
    };

    telegram = async (c: Context<AppEnv>) => {
        const { initData } = this.validated<TelegramLoginDto>(c);
        const session = await this.container(c).resolve(AuthService).loginWithTelegram(initData);
        c.header('Cache-Control', 'no-store');
        return c.json(session);
    };
}
