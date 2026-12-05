import { readdir } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { testApp } from '../helpers/testApp';

let test: Awaited<ReturnType<typeof testApp>>;

beforeEach(async () => {
    test = await testApp();
});
afterEach(() => test?.close());

function call(path: string, token?: string, method = 'GET', body?: unknown) {
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    return test.app.request(`/api/v1${path}`, { method, headers, body: JSON.stringify(body) });
}

async function register(name: string) {
    const response = await call('/auth/register', undefined, 'POST', {
        name,
        email: `${name}@example.test`,
        password: 'test-password-only',
    });
    expect(response.status).toBe(201);
    return (await response.json()).token as string;
}

async function createIdea(token: string) {
    const result = await call('/ideas', token, 'POST', { workingTitle: 'Луна' });
    expect(result.status).toBe(201);
    return (await result.json()).id as number;
}

function upload(
    ideaId: number,
    token: string,
    name: string,
    body: Uint8Array<ArrayBuffer>,
    variantId?: number,
) {
    const query = new URLSearchParams({ name, ...(variantId && { variantId: String(variantId) }) });
    return test.app.request(`/api/v1/ideas/${ideaId}/attachments?${query}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
    });
}

it('attaches two MP3 takes to a scenario and serves private range and download responses', async () => {
    const owner = await register('owner');
    const other = await register('other');
    const ideaId = await createIdea(owner);
    const secondIdea = await createIdea(owner);
    const scenario = await call(`/ideas/${ideaId}/scripts`, owner, 'POST', { label: 'Основной' });
    const variantId = (await scenario.json()).id;
    const bytes = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3, 4]);
    const first = await upload(ideaId, owner, 'Дубль 1.mp3', bytes, variantId);
    const second = await upload(ideaId, owner, 'Дубль 2.mp3', bytes, variantId);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const one = await first.json();
    const two = await second.json();
    expect(one).toMatchObject({ variantId, name: 'Дубль 1.mp3', size: 8, mimeType: 'audio/mpeg' });
    expect((await upload(secondIdea, owner, 'Другой.mp3', bytes, variantId)).status).toBe(404);

    const route = `/ideas/${ideaId}/attachments`;
    expect((await call(route, other)).status).toBe(404);
    expect((await call(`${route}/${one.id}`, other, 'PATCH', { note: 'чужой файл' })).status).toBe(
        404,
    );
    expect(
        (await call(`${route}/${one.id}`, owner, 'PATCH', { note: 'Финальный', variantId: null }))
            .status,
    ).toBe(200);
    expect((await (await call(route, owner)).json()).data).toMatchObject([
        { id: two.id, variantId },
        { id: one.id, note: 'Финальный', variantId: null },
    ]);

    expect((await call(`/idea-files/${one.id}`, owner)).status).toBe(404);
    const crossTicket = new URL(two.url, 'http://localhost');
    crossTicket.search = new URL(one.url, 'http://localhost').search;
    expect((await test.app.request(crossTicket)).status).toBe(404);
    const part = await test.app.request(one.url, { headers: { Range: 'bytes=4-6' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('Content-Range')).toBe('bytes 4-6/8');
    expect(part.headers.get('Accept-Ranges')).toBe('bytes');
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(bytes.slice(4, 7));
    const tail = await test.app.request(one.url, { headers: { Range: 'bytes=-2' } });
    expect(new Uint8Array(await tail.arrayBuffer())).toEqual(bytes.slice(-2));
    const invalidRange = await test.app.request(one.url, { headers: { Range: 'bytes=10-' } });
    expect(invalidRange.status).toBe(416);
    expect(invalidRange.headers.get('Content-Range')).toBe('bytes */8');
    const downloaded = await test.app.request(one.downloadUrl);
    expect(downloaded.headers.get('Content-Disposition')).toMatch(/^attachment;/);
    expect(new Uint8Array(await downloaded.arrayBuffer())).toEqual(bytes);
    const head = await test.app.request(one.url, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers.get('Content-Length')).toBe('8');

    expect((await call(`${route}/${one.id}`, owner, 'DELETE')).status).toBe(204);
    expect((await test.app.request(one.url)).status).toBe(404);
    expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toHaveLength(1);
    expect((await call(`/ideas/${ideaId}`, owner, 'DELETE')).status).toBe(204);
    expect((await test.app.request(two.url)).status).toBe(404);
    expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toEqual([]);
});

it('rejects mislabeled files, limits uploads, and isolates served SVGs', async () => {
    const owner = await register('owner');
    const ideaId = await createIdea(owner);
    const html = new TextEncoder().encode('<html>not an SVG</html>');
    const longName = await upload(ideaId, owner, `${'a'.repeat(177)}.svg`, html);
    expect(longName.status).toBe(422);
    expect(await longName.json()).toMatchObject({
        code: 'VALIDATION_FAILED',
        fieldErrors: { name: [{ code: 'TOO_LONG', params: { max: 180 } }] },
    });
    expect((await upload(ideaId, owner, 'wrong.svg', html)).status).toBe(415);
    expect((await upload(ideaId, owner, 'animation.html', html)).status).toBe(415);
    const oversized = await upload(ideaId, owner, 'large.svg', new Uint8Array(2 * 1024 * 1024 + 1));
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({
        code: 'ATTACHMENT_TOO_LARGE',
        params: { maxMiB: 2 },
    });
    expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toEqual([]);

    const svg = new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg"><circle r="2"/></svg>',
    );
    const created = await upload(ideaId, owner, 'Фон.svg', svg);
    expect(created.status).toBe(201);
    const { url } = await created.json();
    const preview = await test.app.request(url);
    expect(preview.headers.get('Content-Security-Policy')).toContain("sandbox; default-src 'none'");
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(svg);
    const { id } = await (await call('/users/me', owner)).json();
    expect((await call(`/users/${id}`, owner, 'DELETE')).status).toBe(204);
    expect(await readdir(test.container.config.MEDIA_DIRECTORY)).toEqual([]);
});

it('uses shared metadata on materials and matches combined filters on the same file', async () => {
    const owner = await register('owner');
    const other = await register('other');
    const ideaId = await createIdea(owner);
    const anotherIdea = await createIdea(owner);
    const bytes = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3, 4]);
    const first = await (await upload(ideaId, owner, 'Дубль 1.mp3', bytes)).json();
    const second = await (await upload(ideaId, owner, 'Дубль 2.mp3', bytes)).json();
    const tag = await (
        await call('/tags', owner, 'POST', { name: 'Финальная озвучка', color: 'green' })
    ).json();
    const foreignTag = await (await call('/tags', other, 'POST', { name: 'Чужой тег' })).json();
    const narrator = await (
        await call('/fields', owner, 'POST', {
            name: 'Диктор',
            kind: 'select',
            options: ['Маша', 'Саша'],
        })
    ).json();
    const seconds = await (
        await call('/fields', owner, 'POST', { name: 'Секунды', kind: 'number' })
    ).json();
    const root = `/ideas/${ideaId}/attachments`;
    const firstTags = `${root}/${first.id}/tags`;
    const firstFields = `${root}/${first.id}/fields`;
    const tagResult = await call(firstTags, owner, 'PUT', { tagIds: [tag.id] });
    expect(tagResult.status).toBe(200);
    expect(await tagResult.json()).toMatchObject({ tags: [tag] });
    expect((await call(firstTags, owner, 'PUT', { tagIds: [foreignTag.id] })).status).toBe(404);
    expect((await call(firstFields, other, 'PUT', { values: [] })).status).toBe(404);
    expect(
        (
            await call(`/ideas/${anotherIdea}/attachments/${first.id}/fields`, owner, 'PUT', {
                values: [],
            })
        ).status,
    ).toBe(404);
    expect(
        (
            await call(firstFields, owner, 'PUT', {
                values: [
                    { fieldId: narrator.id, value: 'Маша' },
                    { fieldId: seconds.id, value: 85 },
                ],
            })
        ).status,
    ).toBe(200);
    expect(
        (
            await call(`${root}/${second.id}/fields`, owner, 'PUT', {
                values: [{ fieldId: narrator.id, value: 'Саша' }],
            })
        ).status,
    ).toBe(200);

    const count = async (filters: Record<string, string>) => {
        const response = await call('/ideas?' + new URLSearchParams(filters), owner);
        expect(response.status).toBe(200);
        const result = await response.json();
        return result.meta.total;
    };
    expect(await count({ tagId: String(tag.id) })).toBe(0);
    expect(await count({ search: 'финальная ОЗВУЧКА' })).toBe(1);
    expect(await count({ tagId: String(tag.id), tagScope: 'attachment' })).toBe(1);
    expect(
        await count({
            fieldId: String(seconds.id),
            fieldScope: 'attachment',
            fieldMin: '80',
            fieldMax: '90',
        }),
    ).toBe(1);
    const combined = {
        tagId: String(tag.id),
        tagScope: 'attachment',
        fieldId: String(narrator.id),
        fieldScope: 'attachment',
    };
    expect(await count({ ...combined, fieldValue: 'Саша' })).toBe(0);
    expect(await count({ ...combined, fieldValue: 'Маша' })).toBe(1);

    const conflict = await call(`/ideas/${ideaId}/fields`, owner, 'PUT', {
        values: [],
        editedFields: [
            { fieldId: narrator.id, definition: { name: 'Диктор', kind: 'text' }, value: 'Маша' },
        ],
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ code: 'FIELD_IN_USE' });
    expect((await (await call(root, owner)).json()).data).toMatchObject([
        { id: second.id, fields: { [narrator.id]: narrator.options[1].id } },
        {
            id: first.id,
            tags: [tag],
            fields: { [narrator.id]: narrator.options[0].id, [seconds.id]: 85 },
        },
    ]);
    expect((await call(`/tags/${tag.id}`, owner, 'DELETE')).status).toBe(204);
    expect((await call(`/fields/${narrator.id}`, owner, 'DELETE')).status).toBe(204);
    expect((await (await call(root, owner)).json()).data).toMatchObject([
        { id: second.id, fields: {} },
        { id: first.id, tags: [], fields: { [seconds.id]: 85 } },
    ]);
});
