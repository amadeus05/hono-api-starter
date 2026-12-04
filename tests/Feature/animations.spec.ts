import { readdir } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { testApp } from '../helpers/testApp';

it('keeps immutable HTML versions and serves a separate sandboxed preview', async () => {
    const { app, container, close } = await testApp();
    function call(path: string, token?: string, method = 'GET', body?: unknown) {
        return app.request('/api/v1' + path, {
            method,
            headers: {
                ...(token && { Authorization: `Bearer ${token}` }),
                ...(body !== undefined && { 'Content-Type': 'application/json' }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    }
    async function register(name: string) {
        const response = await call('/auth/register', undefined, 'POST', {
            name,
            email: `${name}@example.test`,
            password: 'temporary-test-password',
        });
        expect(response.status).toBe(201);
        return (await response.json()).token as string;
    }
    try {
        const owner = await register('Owner');
        const stranger = await register('Stranger');
        const idea = await call('/ideas', owner, 'POST', { workingTitle: 'Луна' });
        const { id: ideaId } = await idea.json();
        const script = await call(`/ideas/${ideaId}/scripts`, owner, 'POST', { label: 'Основной' });
        const { id: variantId } = await script.json();
        const path = `/ideas/${ideaId}/animations`;
        const created = await call(path, owner, 'POST', { label: 'Полная версия', variantId });
        expect(created.status).toBe(201);
        const { id } = await created.json();
        const other = await call(path, owner, 'POST', { label: 'Короткая версия' });
        const otherId = (await other.json()).id;
        const vpath = `${path}/${id}/versions`;
        const upload = (html: string, token = owner, name = 'final.html') =>
            app.request(
                `/api/v1${vpath}?${new URLSearchParams({ name, note: 'Правка тайминга' })}`,
                {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                    body: html,
                },
            );
        const first =
            '<!doctype html><title>First</title><script>document.body.textContent="v1"</script>';
        const second = '<!doctype html><title>Second</title><svg viewBox="0 0 1 1"></svg>';
        expect((await call(path, stranger)).status).toBe(404);
        expect((await upload(first, stranger)).status).toBe(404);
        expect((await upload('something else')).status).toBe(415);
        expect((await upload(first, owner, 'archive.zip')).status).toBe(422);
        const response = await upload(first);
        expect(response.status).toBe(201);
        const v1 = await response.json();
        expect(v1).toMatchObject({ number: 1, current: false, note: 'Правка тайминга' });
        expect((await call(`${vpath}/${v1.id}/current`, owner, 'PUT')).status).toBe(204);
        const next = await upload(second);
        expect(next.status).toBe(201);
        const v2 = await next.json();
        expect(v2).toMatchObject({ number: 2, current: false });
        expect(
            (await call(`${path}/${otherId}/versions/${v2.id}/current`, owner, 'PUT')).status,
        ).toBe(404);
        const stored = await (await call(path, owner)).json();
        expect(stored.data).toMatchObject([
            {
                id,
                variantId,
                versions: [
                    { number: 2, current: false },
                    { number: 1, current: true },
                ],
            },
            { id: otherId, versions: [] },
        ]);
        expect((await call(`${vpath}/${v2.id}/current`, owner, 'PUT')).status).toBe(204);
        expect((await call(`${vpath}/${v1.id}/current`, owner, 'PUT')).status).toBe(204);

        expect((await call(`/animation-files/${v1.id}`, owner)).status).toBe(404);
        const wrongTicket = v2.url.replace(/\/\d+\?/, `/${v1.id}?`);
        expect((await app.request(wrongTicket)).status).toBe(404);
        const preview = await app.request(v1.url);
        expect(preview.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
        const policy = preview.headers.get('Content-Security-Policy');
        expect(policy).toContain("sandbox allow-scripts; default-src 'none'");
        expect(policy).not.toContain('allow-same-origin');
        expect(await preview.text()).toBe(first);
        const original = await app.request(v2.downloadUrl);
        expect(original.headers.get('Content-Type')).toBe('application/octet-stream');
        expect(original.headers.get('Content-Disposition')).toMatch(/^attachment;/);
        expect(await original.text()).toBe(second);
        expect((await call(`/ideas/${ideaId}`, owner, 'DELETE')).status).toBe(204);
        expect((await app.request(v1.url)).status).toBe(404);
        expect(await readdir(container.config.MEDIA_DIRECTORY)).toEqual([]);
    } finally {
        await close();
    }
});
