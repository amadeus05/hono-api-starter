import { expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { Container } from '../../src/core/container';
import { testApp } from '../helpers/testApp';

it('blocks new registrations while keeping login available', async () => {
    const { app, container, close } = await testApp();
    const credentials = { email: 'studio@example.test', password: 'strong-test-password' };
    const post = (json: object) => ({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
    });
    try {
        const settings = '/api/v1/auth/settings';
        const register = '/api/v1/auth/register';
        expect(await (await app.request(settings)).json()).toEqual({ registrationEnabled: true });
        expect((await app.request(register, post({ ...credentials, name: 'Studio' }))).status).toBe(
            201,
        );

        const closed = createApp(
            new Container(container.db, { ...container.config, REGISTRATION_ENABLED: false }),
        );
        expect(await (await closed.request(settings)).json()).toEqual({
            registrationEnabled: false,
        });
        const denied = await closed.request(
            register,
            post({ ...credentials, email: 'new@example.test', name: 'New user' }),
        );
        expect(denied.status).toBe(403);
        expect(await denied.json()).toMatchObject({ code: 'REGISTRATION_DISABLED' });
        expect((await closed.request('/api/v1/auth/login', post(credentials))).status).toBe(200);
    } finally {
        await close();
    }
});
