import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../../env';
import { BaseController } from '../../../core/BaseController';
import { AuthService } from '../../Services/AuthService';
import type { LoginDto, RegisterDto, TelegramLoginDto } from '../Requests/AuthRequests';
import {
    issueStudioSession,
    issueToken,
    studioSessionLifetime,
    verifyStudioSession,
} from '../../../infrastructure/auth/jwt';

const studioCookie = 'what_if_studio_session';

function cookieOptions(c: Context<AppEnv>) {
    const { hostname, protocol } = new URL(c.req.url);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    return {
        httpOnly: true,
        secure: protocol === 'https:' || !loopback,
        sameSite: 'Strict',
        path: '/api/v1/auth/session',
    } as const;
}

function isStudioRequest(c: Context<AppEnv>) {
    return c.req.header('X-Studio-Session') === '1';
}

export class AuthController extends BaseController {
    register = async (c: Context<AppEnv>) => {
        const id = await this.container(c)
            .resolve(AuthService)
            .register(this.validated<RegisterDto>(c));
        return this.startSession(c, id, 201);
    };

    login = async (c: Context<AppEnv>) => {
        const id = await this.container(c).resolve(AuthService).login(this.validated<LoginDto>(c));
        return this.startSession(c, id, 200);
    };

    telegram = async (c: Context<AppEnv>) => {
        const { initData } = this.validated<TelegramLoginDto>(c);
        const id = await this.container(c).resolve(AuthService).loginWithTelegram(initData);
        return this.startSession(c, id, 200);
    };

    refresh = async (c: Context<AppEnv>) => {
        c.header('Cache-Control', 'no-store');
        const cookie = isStudioRequest(c) ? getCookie(c, studioCookie) : undefined;
        if (!cookie) return c.json({ token: null });

        const container = this.container(c);
        const secret = container.config.JWT_SECRET;
        const id = await verifyStudioSession(cookie, secret).catch(() => null);
        const expectedAccount = c.req.header('X-Studio-Account');
        if (
            id === null ||
            (expectedAccount !== undefined && String(id) !== expectedAccount) ||
            !(await container.resolve(AuthService).hasAccount(id))
        ) {
            return c.json({ token: null });
        }
        return c.json({ token: await issueToken(id, secret) });
    };

    logout = (c: Context<AppEnv>) => {
        c.header('Cache-Control', 'no-store');
        if (isStudioRequest(c)) deleteCookie(c, studioCookie, cookieOptions(c));
        return c.body(null, 204);
    };

    private async startSession(c: Context<AppEnv>, id: number, status: 200 | 201) {
        const secret = this.container(c).config.JWT_SECRET;
        const token = await issueToken(id, secret);
        if (isStudioRequest(c)) {
            setCookie(c, studioCookie, await issueStudioSession(id, secret), {
                ...cookieOptions(c),
                maxAge: studioSessionLifetime,
            });
        }
        c.header('Cache-Control', 'no-store');
        return c.json({ token, tokenType: 'Bearer' }, status);
    }
}
