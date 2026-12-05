import { createHmac } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoleService } from '../../src/infrastructure/authorization/RoleService';
import { MediaService } from '../../src/app/Services/MediaService';
import { MediaLoader } from '../../src/app/Loaders/MediaLoader';
import type { Media } from '../../src/database/schema/media';
import { testApp } from '../helpers/testApp';

let test: Awaited<ReturnType<typeof testApp>>;

afterEach(() => test?.close());

function request(path: string, method = 'GET', payload?: unknown, token?: string) {
    const headers = new Headers();
    if (payload !== undefined) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return test.app.request(`/api/v1${path}`, { method, headers, body: JSON.stringify(payload) });
}

async function register(name: string, email: string) {
    const response = await request('/auth/register', 'POST', {
        name,
        email,
        password: 'test-password-only',
    });
    expect(response.status).toBe(201);
    return (await response.json()).token as string;
}

const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jVjQAAAAASUVORK5CYII=',
    'base64',
);

function upload(token: string, mimeType = 'image/png') {
    const body = new FormData();
    body.append('files[]', new Blob([Uint8Array.from(png)], { type: mimeType }), 'avatar.png');
    return test.app.request('/api/v1/media', {
        method: 'POST',
        body,
        headers: { Authorization: `Bearer ${token}` },
    });
}

describe('User API', () => {
    it('restores Studio access after the bearer expires and clears the persistent cookie on logout', async () => {
        test = await testApp();
        const now = Date.now();
        const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
        const url = 'https://studio.example.test/api/v1';
        const studioHeaders = { 'X-Studio-Session': '1' };

        try {
            const registered = await test.app.request(`${url}/auth/register`, {
                method: 'POST',
                headers: { ...studioHeaders, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'Studio',
                    email: 'studio@example.test',
                    password: 'test-password-only',
                }),
            });
            expect(registered.status).toBe(201);
            const { token } = await registered.json();
            const cookie = registered.headers.get('Set-Cookie')!;
            expect(cookie).toContain('Max-Age=2592000');
            expect(cookie).toContain('Path=/api/v1/auth/session');
            expect(cookie).toContain('HttpOnly');
            expect(cookie).toContain('Secure');
            expect(cookie).toContain('SameSite=Strict');
            const cookiePair = cookie.split(';', 1)[0];
            const headers = { ...studioHeaders, Cookie: cookiePair };
            const session = (headers: HeadersInit, method = 'POST') =>
                test.app.request(`${url}/auth/session`, { method, headers });

            expect(
                (await request('/users/me', 'GET', undefined, cookiePair.split('=')[1])).status,
            ).toBe(401);
            expect(await (await session({ Cookie: cookiePair })).json()).toEqual({ token: null });
            expect(await (await session({ ...headers, 'X-Studio-Account': '999' })).json()).toEqual(
                { token: null },
            );
            clock.mockReturnValue(now + 61 * 60_000);
            expect((await request('/users/me', 'GET', undefined, token)).status).toBe(401);
            const renewed = await session(headers);
            expect(renewed.headers.get('Cache-Control')).toBe('no-store');
            const refreshed = await renewed.json();
            expect((await request('/users/me', 'GET', undefined, refreshed.token)).status).toBe(
                200,
            );
            expect((await session(headers, 'DELETE')).headers.get('Set-Cookie')).toContain(
                'Max-Age=0',
            );
            expect(await (await session(studioHeaders)).json()).toEqual({ token: null });

            clock.mockReturnValue(now + 31 * 24 * 60 * 60_000);
            expect(await (await session(headers)).json()).toEqual({ token: null });
        } finally {
            clock.mockRestore();
        }
    });

    it('saves and reloads collection order and rolls back on an unavailable file', async () => {
        test = await testApp();
        const owner = await register('Owner', 'owner@example.test');
        const stranger = await register('Stranger', 'stranger@example.test');
        const { id } = await (await request('/users/me', 'GET', undefined, owner)).json();
        const [first] = await (await upload(owner)).json();
        const [second] = await (await upload(owner)).json();
        const [foreign] = await (await upload(stranger)).json();
        const { db } = test.container;
        const service = test.container.resolve(MediaService);
        const target = { modelType: 'users', modelId: id, collectionName: 'gallery' };
        const sync = (ids: number[]) =>
            db.transaction((tx) => service.syncMany(tx, target, ids, id));
        const item: { id: number; files: Media[] } = { id, files: [] };
        const loader = new MediaLoader<typeof item>(db, 'users', 'gallery', (user, files) => {
            user.files = files;
        });

        await sync([first.id, second.id]);
        await sync([second.id, first.id]);
        await expect(sync([first.id, foreign.id, second.id])).rejects.toMatchObject({
            status: 403,
        });
        await expect(sync([first.id, first.id])).rejects.toMatchObject({ status: 422 });
        await loader.load([item]);
        expect(item.files.map(({ id, position }) => [id, position])).toEqual([
            [second.id, 0],
            [first.id, 1],
        ]);

        await service.removeFiles(await sync([first.id]));
        await loader.load([item]);
        expect(item.files.map(({ id, position }) => [id, position])).toEqual([[first.id, 0]]);
        expect((await request(`/media/${first.id}`, 'GET', undefined, owner)).status).toBe(200);
        expect((await request(`/media/${second.id}`, 'GET', undefined, owner)).status).toBe(404);
    });

    it('creates an account, logs in, edits its profile and revokes access on delete', async () => {
        test = await testApp();
        const token = await register('One', 'ONE@example.test');
        const login = await request('/auth/login', 'POST', {
            email: 'one@example.test',
            password: 'test-password-only',
        });
        expect(login.status).toBe(200);
        expect(
            (await request('/auth/login', 'POST', { email: 'one@example.test', password: 'wrong' }))
                .status,
        ).toBe(401);
        const me = await request('/users/me', 'GET', undefined, token);
        const profile = await me.json();
        expect(profile).toMatchObject({ name: 'One', email: 'one@example.test', avatar: null });
        expect(profile).not.toHaveProperty('passwordHash');
        expect((await request('/users', 'GET', undefined, token)).status).toBe(404);
        expect((await request(`/users/${profile.id}`, 'PATCH', { name: '' }, token)).status).toBe(
            422,
        );
        const updated = await request(
            `/users/${profile.id}`,
            'PATCH',
            { name: 'New name', role: 'admin' },
            token,
        );
        expect(await updated.json()).toMatchObject({ name: 'New name' });
        expect((await request(`/users/${profile.id}`, 'DELETE', undefined, token)).status).toBe(
            204,
        );
        expect((await request('/users/me', 'GET', undefined, token)).status).toBe(401);
    });

    it('uses permissions for admin routes and loads avatar metadata with the list', async () => {
        test = await testApp({ RBAC_ENABLED: 'true' });
        const admin = await register('Administrator', 'admin@example.test');
        const user = await register('Member', 'member@example.test');
        const { id } = await (await request('/users/me', 'GET', undefined, user)).json();
        expect((await request(`/users/${id}`, 'PATCH', { name: 'Changed' }, admin)).status).toBe(
            403,
        );
        expect((await request('/users', 'GET', undefined, admin)).status).toBe(403);

        expect((await upload(user, 'image/jpeg')).status).toBe(422);
        const uploaded = await upload(user);
        expect(uploaded.status).toBe(201);
        const [avatar] = await uploaded.json();
        expect(avatar).toMatchObject({ modelType: null, modelId: null });
        expect((await request(`/media/${avatar.id}`, 'GET', undefined, admin)).status).toBe(403);
        expect((await request(`/users/${id}`, 'PATCH', { mediaId: avatar.id }, user)).status).toBe(
            200,
        );
        expect((await request(`/media/${avatar.id}/file`, 'GET', undefined, admin)).status).toBe(
            403,
        );
        await test.container.resolve(RoleService).grantAdmin(1);
        const list = await request(
            '/users?search=Mem&name=Member&perPage=1',
            'GET',
            undefined,
            admin,
        );
        expect(list.status).toBe(200);
        const result = await list.json();
        expect(result.meta).toMatchObject({ total: 1, perPage: 1 });
        const partialName = await request('/users?name=Mem', 'GET', undefined, admin);
        expect((await partialName.json()).meta.total).toBe(0);
        expect(result.data[0]).toMatchObject({ id, avatar: { mimeType: avatar.mimeType } });
        expect(result.data[0]).not.toHaveProperty('email');
        const image = await request(`/media/${avatar.id}/file`, 'GET', undefined, admin);
        expect(image.headers.get('Content-Type')).toBe(avatar.mimeType);
        expect(Buffer.from(await image.arrayBuffer())).toEqual(png);
    });

    it('replaces and clears an avatar, and rolls back a request using another uploader’s file', async () => {
        test = await testApp();
        const owner = await register('Owner', 'owner@example.test');
        const stranger = await register('Stranger', 'stranger@example.test');
        const { id } = await (await request('/users/me', 'GET', undefined, owner)).json();
        const [first] = await (await upload(owner)).json();
        const [foreign] = await (await upload(stranger)).json();
        const path = `/users/${id}`;
        expect((await request(path, 'PATCH', { mediaId: first.id }, owner)).status).toBe(200);
        expect(
            (await request(path, 'PATCH', { name: 'Changed', mediaId: foreign.id }, owner)).status,
        ).toBe(403);
        expect(await (await request(path, 'GET', undefined, owner)).json()).toMatchObject({
            name: 'Owner',
            avatar: { id: first.id },
        });
        expect((await request(`/media/${foreign.id}`, 'DELETE', undefined, owner)).status).toBe(
            403,
        );

        const [replacement] = await (await upload(owner)).json();
        const updated = await request(path, 'PATCH', { mediaId: replacement.id }, owner);
        expect(await updated.json()).toMatchObject({
            avatar: {
                id: replacement.id,
                modelType: 'users',
                modelId: id,
                collectionName: 'avatar',
            },
        });
        expect((await request(`/media/${first.id}`, 'GET', undefined, owner)).status).toBe(404);
        expect(await (await request(path, 'PATCH', { mediaId: null }, owner)).json()).toMatchObject(
            { avatar: null },
        );
        expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toHaveLength(1);
        const media = test.container.resolve(MediaService);
        expect(await media.cleanOrphans(new Date(Date.now() + 60_000))).toBe(1);
        expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toEqual([]);
    });

    it('accepts signed Mini App data, rejects expired data and supports Telegram-only mode', async () => {
        const botToken = 'test-bot-token';
        test = await testApp({ AUTH_PROVIDERS: 'telegram', TELEGRAM_BOT_TOKEN: botToken });
        function initData(authDate: number) {
            const fields = new URLSearchParams({
                auth_date: String(authDate),
                user: JSON.stringify({ id: 42, first_name: 'Mini App' }),
            });
            const data = [...fields].map(([key, value]) => `${key}=${value}`).join('\n');
            const key = createHmac('sha256', 'WebAppData').update(botToken).digest();
            fields.set('hash', createHmac('sha256', key).update(data).digest('hex'));
            return fields.toString();
        }

        const now = Math.floor(Date.now() / 1000);
        expect(
            (await request('/auth/telegram', 'POST', { initData: initData(now - 301) })).status,
        ).toBe(401);
        expect(
            (
                await request('/auth/telegram', 'POST', {
                    initData: initData(now) + '&query_id=tampered',
                })
            ).status,
        ).toBe(401);
        const login = await request('/auth/telegram', 'POST', { initData: initData(now) });
        expect(login.status).toBe(200);
        const { token } = await login.json();
        const me = await request('/users/me', 'GET', undefined, token);
        expect(await me.json()).toMatchObject({ name: 'Mini App', email: null });
        expect((await request('/auth/login', 'POST', {})).status).toBe(404);
    });
});
