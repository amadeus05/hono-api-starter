import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ScriptService } from '../../src/app/Services/ScriptService';
import { testApp } from '../helpers/testApp';

let test: Awaited<ReturnType<typeof testApp>>;

beforeEach(async () => {
    test = await testApp();
});

afterEach(() => test?.close());

function request(path: string, token?: string, method = 'GET', payload?: unknown) {
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (payload !== undefined) headers.set('Content-Type', 'application/json');
    return test.app.request(`/api/v1${path}`, {
        method,
        headers,
        body: JSON.stringify(payload),
    });
}

async function register(name: string) {
    const response = await request('/auth/register', undefined, 'POST', {
        name,
        email: `${name.toLowerCase()}@example.test`,
        password: 'test-password-only',
    });
    expect(response.status).toBe(201);
    return (await response.json()).token as string;
}

async function createIdea(token: string, workingTitle: string, status = 'inbox') {
    const response = await request('/ideas', token, 'POST', { workingTitle, status, ownerId: 999 });
    expect(response.status).toBe(201);
    const idea = await response.json();
    expect(idea).not.toHaveProperty('ownerId');
    return idea.id as number;
}

it('creates private ideas and validates search, status, sorting, and pagination', async () => {
    expect((await request('/ideas')).status).toBe(401);
    const owner = await register('Owner');
    const stranger = await register('Stranger');
    const ideaId = await createIdea(owner, 'Что если исчезнут ТЕНИ', 'writing');
    await createIdea(owner, 'Тени на Луне', 'inbox');
    await createIdea(stranger, 'Тени в городе', 'writing');

    const query = new URLSearchParams({ search: 'тени', status: 'writing', perPage: '1' });
    const list = await request(`/ideas?${query}`, owner);
    expect(await list.json()).toMatchObject({
        data: [{ id: ideaId }],
        meta: { total: 1, perPage: 1 },
    });
    expect((await request('/ideas?sort_by=ownerId', owner)).status).toBe(422);
    expect((await request('/ideas?perPage=0', owner)).status).toBe(422);
    expect((await request(`/ideas/${ideaId}`, stranger)).status).toBe(404);
    expect((await request(`/ideas/${ideaId}`, stranger, 'DELETE')).status).toBe(404);
    expect(
        (await request(`/ideas/${ideaId}`, owner, 'PATCH', { workingTitle: 'Луна' })).status,
    ).toBe(200);
    expect((await (await request(`/ideas?${query}`, owner)).json()).meta.total).toBe(0);
});

it('blocks stale script writes and restores a version with a backup of the current draft', async () => {
    const owner = await register('Owner');
    const stranger = await register('Stranger');
    const ideaId = await createIdea(owner, 'Moon');
    const scripts = `/ideas/${ideaId}/scripts`;
    const create = await request(scripts, owner, 'POST', { label: 'Main', draftText: 'First' });
    expect(create.status).toBe(201);
    const { id: variantId, revision } = await create.json();
    const variant = `${scripts}/${variantId}`;
    expect(revision).toBe(0);
    expect((await request(variant, stranger)).status).toBe(404);
    const otherIdea = await createIdea(owner, 'Sun');
    expect((await request(`/ideas/${otherIdea}/scripts/${variantId}`, owner)).status).toBe(404);
    const saved = await request(`${variant}/versions`, owner, 'POST', {
        label: 'First version',
        revision,
    });
    expect(saved.status).toBe(201);
    const { id: versionId } = await saved.json();

    const edits = await Promise.all([
        request(variant, owner, 'PATCH', { revision: 0, draftText: 'Second' }),
        request(variant, owner, 'PATCH', { revision: 0, draftText: 'Third' }),
    ]);
    const changed = edits.find((response) => response.status === 200);
    const conflict = edits.find((response) => response.status === 409);
    expect(changed).toBeDefined();
    expect(await conflict?.json()).toMatchObject({
        code: 'REVISION_CONFLICT',
        params: { currentRevision: 1 },
    });
    const current = await changed?.json();

    const restorePath = `${variant}/versions/${versionId}/restore`;
    expect((await request(restorePath, owner, 'POST', { revision: 0 })).status).toBe(409);
    const history = async () => (await (await request(`${variant}/versions`, owner)).json()).data;
    expect(await history()).toHaveLength(1);

    await test.container.db.run(sql`CREATE TRIGGER reject_version_backup
        BEFORE INSERT ON script_versions WHEN NEW.label = 'Before restore'
        BEGIN SELECT RAISE(ABORT, 'test backup failure'); END`);
    const service = test.container.resolve(ScriptService);
    await expect(service.restore(ideaId, variantId, versionId, 1)).rejects.toThrow();
    expect(await (await request(variant, owner)).json()).toMatchObject(current);
    expect(await history()).toHaveLength(1);
    await test.container.db.run(sql`DROP TRIGGER reject_version_backup`);

    const restored = await request(restorePath, owner, 'POST', { revision: 1 });
    expect(await restored.json()).toMatchObject({ draftText: 'First', revision: 2 });
    const [backup] = await history();
    expect(backup).toMatchObject({ sourceRevision: 1 });
    const savedBackup = await request(`${variant}/versions/${backup.id}`, owner);
    expect(await savedBackup.json()).toMatchObject({ body: current.draftText });
});
