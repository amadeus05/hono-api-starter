import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ScriptService } from '../../src/app/Services/ScriptService';
import { testApp } from '../helpers/testApp';

let test: Awaited<ReturnType<typeof testApp>>;

beforeEach(async () => {
    test = await testApp();
});

it('returns stable codes, parameters and legacy messages for API errors', async () => {
    const owner = await register('ErrorContract');
    const unauthorized = await request('/ideas');
    expect(unauthorized.status).toBe(401);
    expect(await unauthorized.json()).toMatchObject({ code: 'UNAUTHORIZED' });

    const invalid = await request('/ideas', owner, 'POST', {
        workingTitle: '',
        titleVariants: [''],
    });
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toMatchObject({
        code: 'VALIDATION_FAILED',
        errors: { 'titleVariants.0': [expect.any(String)] },
        fieldErrors: {
            'titleVariants.0': [
                { code: 'TOO_SHORT', params: { min: 1, inclusive: true, exact: false } },
            ],
        },
    });

    const invalidChoices = await request('/fields', owner, 'POST', {
        name: 'Topics',
        kind: 'select',
    });
    expect(invalidChoices.status).toBe(422);
    expect(await invalidChoices.json()).toMatchObject({
        fieldErrors: { options: [{ code: 'FIELD_CHOICES_REQUIRED' }] },
    });

    const field = await (
        await request('/fields', owner, 'POST', { name: 'Duration', kind: 'number' })
    ).json();
    const reversed = await request(`/ideas?fieldId=${field.id}&fieldMin=42&fieldMax=12`, owner);
    expect(reversed.status).toBe(422);
    expect(await reversed.json()).toMatchObject({
        code: 'FIELD_RANGE_INVALID',
        params: { min: 42, max: 12 },
    });

    const oversized = await request('/ideas', owner, 'POST', { workingTitle: 'x'.repeat(70_000) });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body is too large',
    });
});

it('summarizes ideas by stage for the signed-in owner', async () => {
    const owner = await register('SummaryOwner');
    const other = await register('SummaryOther');
    expect((await request('/ideas/summary')).status).toBe(401);
    const empty = await request('/ideas/summary', owner);
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ data: [] });

    await createIdea(owner, 'First idea');
    await createIdea(owner, 'Second idea');
    const id = await createIdea(owner, 'Animation in progress');
    expect((await request(`/ideas/${id}`, owner, 'PATCH', { status: 'producing' })).status).toBe(
        200,
    );
    await createIdea(other, 'Private idea');

    const summary = await request('/ideas/summary', owner);
    expect(summary.status).toBe(200);
    expect(await summary.json()).toEqual({
        data: [
            { status: 'inbox', count: 2 },
            { status: 'producing', count: 1 },
        ],
    });
});

it('assigns owned tags to a script without changing its draft revision', async () => {
    const owner = await register('ScriptOwner');
    const other = await register('ScriptOther');
    const id = await createIdea(owner, 'Script tags');
    const collection = '/ideas/' + id + '/scripts';
    const script = await (await request(collection, owner, 'POST', { label: 'First' })).json();
    const sibling = await (await request(collection, owner, 'POST', { label: 'Second' })).json();
    const tag = await (await request('/tags', owner, 'POST', { name: 'Voice' })).json();
    const foreign = await (await request('/tags', other, 'POST', { name: 'Private' })).json();
    const path = collection + '/' + script.id;
    expect((await request(path + '/tags', other, 'PUT', { tagIds: [tag.id] })).status).toBe(404);
    const saved = await request(path + '/tags', owner, 'PUT', { tagIds: [tag.id, tag.id] });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ data: [tag] });
    expect((await request(path + '/tags', owner, 'PUT', { tagIds: [foreign.id] })).status).toBe(
        404,
    );
    expect(await (await request(path, owner)).json()).toMatchObject({ revision: 0, tags: [tag] });
    expect(await (await request(collection + '/' + sibling.id, owner)).json()).toMatchObject({
        tags: [],
    });
    expect((await request('/tags/' + tag.id, owner, 'DELETE')).status).toBe(204);
    expect(await (await request(path, owner)).json()).toMatchObject({ tags: [] });
});

afterEach(() => test?.close());

it('stores custom field values per script and protects values across the shared catalog', async () => {
    const owner = await register('ScriptFieldOwner');
    const other = await register('ScriptFieldOther');
    const id = await createIdea(owner, 'Script fields');
    const idea = '/ideas/' + id;
    const collection = idea + '/scripts';
    const first = await (await request(collection, owner, 'POST', { label: 'First' })).json();
    const second = await (await request(collection, owner, 'POST', { label: 'Second' })).json();
    const path = collection + '/' + first.id;
    const definition = { name: 'Narrator', kind: 'text' };
    const added = await request(path + '/fields', owner, 'PUT', {
        values: [],
        newFields: [{ definition, value: 'Alice' }],
    });
    expect(added.status).toBe(200);
    const {
        data: [field],
    } = await (await request('/fields', owner)).json();
    expect(await added.json()).toEqual({ data: { [field.id]: 'Alice' } });

    const values = { values: [{ fieldId: field.id, value: 'Bob' }] };
    expect((await request(path + '/fields', other, 'PUT', values)).status).toBe(404);
    const secondPath = collection + '/' + second.id;
    expect((await request(secondPath + '/fields', owner, 'PUT', values)).status).toBe(200);
    expect(await (await request(secondPath, owner)).json()).toMatchObject({
        fields: { [field.id]: 'Bob' },
    });
    expect(
        (
            await request(idea + '/fields', owner, 'PUT', {
                values: [],
                editedFields: [
                    { fieldId: field.id, definition: { ...definition, kind: 'number' }, value: 12 },
                ],
            })
        ).status,
    ).toBe(409);
    expect(
        (await request(path + '/versions', owner, 'POST', { label: 'Draft', revision: 0 })).status,
    ).toBe(201);
    expect(await (await request(path, owner)).json()).toMatchObject({
        revision: 0,
        fields: { [field.id]: 'Alice' },
    });
    expect((await request('/fields/' + field.id, owner, 'DELETE')).status).toBe(204);
    expect(await (await request(path, owner)).json()).toMatchObject({ fields: {} });
});

it('finds ideas by metadata on the same script and returns the first matching variant', async () => {
    const owner = await register('ScriptFilterOwner');
    const ideaId = await createIdea(owner, 'Moon disappears');
    const ideaPath = `/ideas/${ideaId}`;
    const scripts = `${ideaPath}/scripts`;
    const first = await (await request(scripts, owner, 'POST', { label: 'First' })).json();
    const second = await (await request(scripts, owner, 'POST', { label: 'Second' })).json();
    const tag = await (await request('/tags', owner, 'POST', { name: 'Voice' })).json();
    const field = await (
        await request('/fields', owner, 'POST', { name: 'Duration', kind: 'number' })
    ).json();
    const tagIds = { tagIds: [tag.id] };
    const values = { values: [{ fieldId: field.id, value: 45 }] };
    const tagFilter = { tagScope: 'script', tagId: String(tag.id) };
    const fieldFilter = { fieldScope: 'script', fieldId: String(field.id), fieldMin: '30' };
    async function list(filters: Record<string, string>) {
        const response = await request(`/ideas?${new URLSearchParams(filters)}`, owner);
        expect(response.status).toBe(200);
        return response.json();
    }

    expect((await request(`${scripts}/${first.id}/tags`, owner, 'PUT', tagIds)).status).toBe(200);
    expect((await request(`${scripts}/${second.id}/fields`, owner, 'PUT', values)).status).toBe(
        200,
    );
    expect(await list(tagFilter)).toMatchObject({
        data: [{ id: ideaId, matchedScript: { id: first.id, label: 'First' } }],
    });
    expect(await list(fieldFilter)).toMatchObject({
        data: [{ id: ideaId, matchedScript: { id: second.id, label: 'Second' } }],
    });
    expect(await list({ ...tagFilter, ...fieldFilter })).toMatchObject({
        data: [],
        meta: { total: 0 },
    });

    expect((await request(`${ideaPath}/tags`, owner, 'PUT', tagIds)).status).toBe(200);
    expect(await list({ ...tagFilter, tagScope: 'idea', ...fieldFilter })).toMatchObject({
        data: [{ id: ideaId, matchedScript: { id: second.id } }],
    });
    expect((await request(`${scripts}/${second.id}/tags`, owner, 'PUT', tagIds)).status).toBe(200);
    expect(await list({ ...tagFilter, ...fieldFilter })).toMatchObject({
        data: [{ id: ideaId, matchedScript: { id: second.id } }],
    });

    expect((await request(`${scripts}/${first.id}/fields`, owner, 'PUT', values)).status).toBe(200);
    expect(await list({ ...tagFilter, ...fieldFilter, perPage: '1' })).toMatchObject({
        data: [{ id: ideaId, matchedScript: { id: first.id, label: 'First' } }],
        meta: { total: 1, lastPage: 1 },
    });
    const unfiltered = await list({});
    expect(unfiltered.data[0]).not.toHaveProperty('matchedScript');
});

it('edits field definitions from the catalog while preserving saved script values', async () => {
    const owner = await register('CatalogOwner');
    const ideaId = await createIdea(owner, 'Catalog choices');
    const scripts = `/ideas/${ideaId}/scripts`;
    const script = await (await request(scripts, owner, 'POST', { label: 'Script' })).json();
    const definition = { name: 'Narrator', kind: 'select', options: ['Alice', 'Sam'] };
    const field = await (await request('/fields', owner, 'POST', definition)).json();
    const alice = field.options[0].id as string;
    const values = `${scripts}/${script.id}/fields`;
    expect(
        (await request(values, owner, 'PUT', { values: [{ fieldId: field.id, value: 'Alice' }] }))
            .status,
    ).toBe(200);
    const update = (data: unknown) => request(`/fields/${field.id}`, owner, 'PATCH', data);
    const allowed = await update({
        ...definition,
        options: ['Taylor', { id: alice, label: 'Alicia' }],
    });
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({
        options: [{ label: 'Taylor' }, { id: alice, label: 'Alicia' }],
    });
    expect(await (await request(`${scripts}/${script.id}`, owner)).json()).toMatchObject({
        fields: { [field.id]: alice },
    });
    for (const fieldValue of [alice, 'Alicia', 'Alice']) {
        const url = `/ideas?${new URLSearchParams({ fieldId: String(field.id), fieldScope: 'script', fieldValue })}`;
        const result = await request(url, owner);
        expect(result.status).toBe(200);
        expect(await result.json()).toMatchObject({
            meta: { total: fieldValue === 'Alice' ? 0 : 1 },
        });
    }
    for (const change of [
        { ...definition, options: ['Taylor'] },
        { ...definition, kind: 'number', options: [] },
    ]) {
        const response = await update(change);
        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({ code: 'FIELD_IN_USE' });
    }
    expect(
        (await request(values, owner, 'PUT', { values: [{ fieldId: field.id, value: null }] }))
            .status,
    ).toBe(200);
    expect((await update({ ...definition, kind: 'number', options: [] })).status).toBe(200);
});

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

it('keeps previous idea titles on promotion and searches only the owner’s variants', async () => {
    const owner = await register('TitlesOwner');
    const other = await register('TitlesOther');
    const id = await createIdea(owner, 'Остановка времени', 'writing');
    const path = '/ideas/' + id;
    expect(await (await request(path, owner)).json()).toMatchObject({ titleVariants: [] });

    const renamed = await request(path, owner, 'PATCH', {
        workingTitle: 'Тихий город',
        titleVariants: [
            'Закат без конца',
            '  ЗАКАТ БЕЗ КОНЦА  ',
            'Тихий город',
            'Остановка времени',
        ],
    });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({
        workingTitle: 'Тихий город',
        titleVariants: ['Закат без конца', 'Остановка времени'],
    });
    const another = await request('/ideas', other, 'POST', {
        workingTitle: 'Другая идея',
        titleVariants: ['Закат без конца'],
        status: 'writing',
    });
    expect(another.status).toBe(201);
    expect((await request(path, other, 'PATCH', { titleVariants: ['Подмена'] })).status).toBe(404);

    const search = async (term: string) =>
        (
            await request(
                '/ideas?' + new URLSearchParams({ search: term, status: 'writing' }),
                owner,
            )
        ).json();
    expect(await search('ЗАКАТ')).toMatchObject({
        data: [{ id, workingTitle: 'Тихий город' }],
        meta: { total: 1 },
    });
    expect(await search('ОСТАНОВКА')).toMatchObject({ data: [{ id }], meta: { total: 1 } });

    const promotion = {
        workingTitle: 'Закат без конца',
        titleVariants: ['Остановка времени', 'Тихий город'],
    };
    for (let attempt = 0; attempt < 2; attempt++) {
        const saved = await request(path, owner, 'PATCH', promotion);
        expect(saved.status).toBe(200);
        expect(await saved.json()).toMatchObject({
            workingTitle: 'Закат без конца',
            titleVariants: ['Остановка времени', 'Тихий город'],
        });
    }
    const cleared = await request(path, owner, 'PATCH', { titleVariants: [] });
    expect(await cleared.json()).toMatchObject({
        workingTitle: 'Закат без конца',
        titleVariants: [],
    });
    expect(await search('ОСТАНОВКА')).toMatchObject({ data: [], meta: { total: 0 } });
});

it('keeps the existing idea when a title update exceeds the variant limit', async () => {
    const owner = await register('TitlesLimit');
    const id = await createIdea(owner, 'Основное название');
    const path = '/ideas/' + id;
    const rejected = await request(path, owner, 'PATCH', {
        workingTitle: 'Новое название',
        titleVariants: Array.from({ length: 101 }, (_, index) => 'Вариант ' + index),
    });
    expect(rejected.status).toBe(422);
    expect(await (await request(path, owner)).json()).toMatchObject({
        workingTitle: 'Основное название',
        titleVariants: [],
    });
});

it('manages private tags and filters ideas without affecting the count or other accounts', async () => {
    const owner = await register('Owner');
    const other = await register('Other');
    const ideaId = await createIdea(owner, 'Лунная база', 'writing');
    const otherIdea = await createIdea(other, 'Другая история', 'writing');
    await createIdea(owner, 'Другая идея');

    const tagResponse = await request('/tags', owner, 'POST', { name: 'Космос', color: 'blue' });
    expect(tagResponse.status).toBe(201);
    const tag = await tagResponse.json();
    const duplicate = await request('/tags', owner, 'POST', { name: '  КОСМОС  ' });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ code: 'TAG_NAME_CONFLICT' });
    const otherTagResponse = await request('/tags', other, 'POST', { name: 'Космос' });
    expect(otherTagResponse.status).toBe(201);
    const otherTag = await otherTagResponse.json();
    expect(await (await request('/tags', owner)).json()).toEqual({ data: [tag] });
    expect((await request('/tags/' + tag.id, other, 'PATCH', { name: 'Чужой' })).status).toBe(404);

    const path = `/ideas/${ideaId}/tags`;
    expect(
        (await request(`/ideas/${otherIdea}/tags`, owner, 'PUT', { tagIds: [tag.id] })).status,
    ).toBe(404);
    const assigned = await request(path, owner, 'PUT', { tagIds: [tag.id, tag.id] });
    expect(await assigned.json()).toMatchObject({ tags: [tag] });
    expect((await request(path, owner, 'PUT', { tagIds: [otherTag.id] })).status).toBe(404);

    const query = new URLSearchParams({
        tagId: String(tag.id),
        search: 'КОСМОС',
        status: 'writing',
    });
    const result = await request('/ideas?' + query, owner);
    expect(await result.json()).toMatchObject({
        data: [{ id: ideaId, tags: [tag] }],
        meta: { total: 1 },
    });
    const rename = await request('/tags/' + tag.id, owner, 'PATCH', {
        name: 'Наука',
        color: 'green',
    });
    expect(await rename.json()).toMatchObject({ id: tag.id, name: 'Наука', color: 'green' });
    const sameName = await (await request('/tags', owner, 'POST', { name: 'Драма' })).json();
    expect((await request('/tags/' + tag.id, owner, 'PATCH', { name: sameName.name })).status).toBe(
        409,
    );
    const byNewName = await request('/ideas?' + new URLSearchParams({ search: 'НАУКА' }), owner);
    expect(await byNewName.json()).toMatchObject({ meta: { total: 1 } });

    expect((await request('/tags/' + tag.id, owner, 'DELETE')).status).toBe(204);
    expect(await (await request(`/ideas/${ideaId}`, owner)).json()).toMatchObject({ tags: [] });
});

it('stores typed custom fields and filters ideas by ranges and values', async () => {
    const owner = await register('Owner');
    const other = await register('Other');
    const ideaId = await createIdea(owner, 'Луна');
    const second = await createIdea(owner, 'Море');
    const create = async (token: string, name: string, kind: string, options?: string[]) => {
        const response = await request('/fields', token, 'POST', { name, kind, options });
        expect(response.status).toBe(201);
        return (await response.json()).id as number;
    };
    const duration = await create(owner, 'Длительность', 'number');
    const ready = await create(owner, 'Готово', 'boolean');
    const note = await create(owner, 'Формат', 'text');
    const deadline = await create(owner, 'Дата', 'date');
    const actor = await create(owner, 'Диктор', 'select', ['Маша', 'Олег']);
    const catalog = await (await request('/fields', owner)).json();
    const actorOption = catalog.data.find(({ id }: { id: number }) => id === actor).options[0].id;
    const reference = await create(owner, 'Референс', 'link');
    const privateField = await create(other, 'Чужое поле', 'text');
    expect((await request(`/fields/${duration}`, other, 'PATCH', { name: 'Чужое' })).status).toBe(
        404,
    );

    const values = (id: number, entries: [number, string | number | boolean | null][]) =>
        request(`/ideas/${id}/fields`, owner, 'PUT', {
            values: entries.map(([fieldId, value]) => ({ fieldId, value })),
        });
    const set = await values(ideaId, [
        [duration, 90],
        [ready, false],
        [note, 'Научная фантастика'],
        [deadline, '2026-12-04'],
        [actor, 'Маша'],
        [reference, 'https://example.com/Storyboard'],
    ]);
    expect(set.status).toBe(200);
    expect(await set.json()).toMatchObject({
        fields: {
            [duration]: 90,
            [ready]: false,
            [actor]: actorOption,
            [reference]: 'https://example.com/Storyboard',
        },
    });
    expect(
        (
            await values(second, [
                [duration, 150],
                [ready, true],
                [deadline, '2026-12-22'],
            ])
        ).status,
    ).toBe(200);
    expect(
        (
            await values(ideaId, [
                [duration, 22],
                [actor, 'Петя'],
            ])
        ).status,
    ).toBe(422);
    expect((await values(ideaId, [[deadline, '2026-02-30']])).status).toBe(422);
    expect((await values(ideaId, [[privateField, 'Недоступно']])).status).toBe(404);
    expect((await request(`/ideas?fieldId=${privateField}`, owner)).status).toBe(404);

    async function match(id: number, filter: Record<string, string>) {
        const query = new URLSearchParams({ fieldId: String(id), ...filter });
        const response = await request('/ideas?' + query, owner);
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ data: [{ id: ideaId }], meta: { total: 1 } });
    }
    await match(duration, { fieldMin: '89', fieldMax: '91' });
    await match(deadline, { fieldMin: '2026-12-01', fieldMax: '2026-12-05' });
    await match(note, { fieldValue: 'ФАНТАСТИКА' });
    await match(ready, { fieldValue: 'false' });
    await match(actor, { fieldValue: 'Маша' });
    await match(reference, { fieldValue: 'storyboard' });
    expect((await values(ideaId, [[reference, 'javascript:alert(1)']])).status).toBe(422);
    expect((await values(ideaId, [[reference, 'https://']])).status).toBe(422);
    expect((await values(ideaId, [[ready, null]])).status).toBe(200);
    expect((await request(`/fields/${actor}`, owner, 'DELETE')).status).toBe(204);
    const reloaded = (await (await request(`/ideas/${ideaId}`, owner)).json()).fields;
    expect(reloaded).not.toHaveProperty(String(ready));
    expect(reloaded).not.toHaveProperty(String(actor));
});

it('saves inline field definitions and values together and rolls back the batch on conflicts', async () => {
    const owner = await register('Owner');
    const ideaId = await createIdea(owner, 'Луна');
    const path = `/ideas/${ideaId}/fields`;
    const result = await request(path, owner, 'PUT', {
        values: [],
        newFields: [
            { definition: { name: 'Длительность', kind: 'number' }, value: 80 },
            { definition: { name: 'Серия', kind: 'text' } },
        ],
    });
    expect(result.status).toBe(200);
    const { data: fields } = await (await request('/fields', owner)).json();
    const [duration, series] = fields;
    expect(fields).toHaveLength(2);
    expect((await result.json()).fields).toEqual({ [duration.id]: 80 });
    expect(series.name).toBe('Серия');

    const rejected = await request(path, owner, 'PUT', {
        values: [{ fieldId: duration.id, value: 120 }],
        newFields: [
            { definition: { name: 'Диктор', kind: 'text' }, value: 'Маша' },
            { definition: { name: 'СЕРИЯ', kind: 'text' } },
        ],
    });
    expect(rejected.status).toBe(409);
    expect(await (await request('/fields', owner)).json()).toEqual({ data: fields });
    expect((await (await request(`/ideas/${ideaId}`, owner)).json()).fields).toEqual({
        [duration.id]: 80,
    });

    const second = await createIdea(owner, 'Марс');
    expect(
        (
            await request(`/ideas/${second}/fields`, owner, 'PUT', {
                values: [{ fieldId: duration.id, value: 33 }],
            })
        ).status,
    ).toBe(200);
    const conflict = await request(path, owner, 'PUT', {
        values: [],
        editedFields: [
            {
                fieldId: duration.id,
                definition: { name: 'Время', kind: 'text' },
                value: '80 секунд',
            },
        ],
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ code: 'FIELD_IN_USE' });
    const updated = await request(path, owner, 'PUT', {
        values: [],
        editedFields: [
            {
                fieldId: duration.id,
                definition: { name: 'Хронометраж', kind: 'number' },
                value: 120,
            },
        ],
        deletedFieldIds: [series.id],
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).fields).toEqual({ [duration.id]: 120 });
    expect((await (await request(`/ideas/${second}`, owner)).json()).fields).toEqual({
        [duration.id]: 33,
    });
    expect(await (await request('/fields', owner)).json()).toMatchObject({
        data: [{ id: duration.id, name: 'Хронометраж' }],
    });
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

it('manages script and version labels independently of drafts and keeps materials after deleting a script', async () => {
    const owner = await register('ScriptManager');
    const stranger = await register('ScriptStranger');
    const idea = `/ideas/${await createIdea(owner, 'Moon')}`;
    const scripts = `${idea}/scripts`;
    const { id } = await (
        await request(scripts, owner, 'POST', { label: 'Main', draftText: 'Original draft' })
    ).json();
    const variant = `${scripts}/${id}`;
    const history = `${variant}/versions`;
    const saveVersion = async (label: string) => {
        const result = await request(history, owner, 'POST', { label, revision: 0 });
        expect(result.status).toBe(201);
        return (await result.json()).id;
    };
    const version = `${history}/${await saveVersion('First')}`;
    const retainedVersion = await saveVersion('Second');
    const animation = await request(`${idea}/animations`, owner, 'POST', {
        label: 'Storyboard',
        variantId: id,
    });
    expect(animation.status).toBe(201);
    const file = await test.app.request(
        `/api/v1${idea}/attachments?name=voice.mp3&variantId=${id}`,
        {
            method: 'POST',
            headers: { Authorization: `Bearer ${owner}` },
            body: new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3, 4]),
        },
    );
    expect(file.status).toBe(201);

    expect((await request(`${variant}/label`, stranger, 'PUT', { label: 'Other' })).status).toBe(
        404,
    );
    expect((await request(`${variant}/label`, owner, 'PUT', { label: '  ' })).status).toBe(422);
    expect(
        await (await request(`${variant}/label`, owner, 'PUT', { label: ' New label ' })).json(),
    ).toEqual({ id, label: 'New label' });
    expect(
        await (
            await request(variant, owner, 'PATCH', { revision: 0, draftText: 'Edited draft' })
        ).json(),
    ).toMatchObject({ label: 'New label', draftText: 'Edited draft', revision: 1 });

    const another = await (await request(scripts, owner, 'POST', { label: 'Another' })).json();
    const wrongVersion = `${scripts}/${another.id}/versions/${retainedVersion}`;
    expect((await request(wrongVersion, owner, 'PATCH', { label: 'Wrong' })).status).toBe(404);
    expect((await request(wrongVersion, owner, 'DELETE')).status).toBe(404);
    expect(
        (await request(version, owner, 'PATCH', { label: 'Renamed snapshot', body: 'Edited' }))
            .status,
    ).toBe(422);
    expect((await request(version, owner, 'PATCH', { label: 'Renamed snapshot' })).status).toBe(
        200,
    );
    expect(await (await request(version, owner)).json()).toMatchObject({
        label: 'Renamed snapshot',
        body: 'Original draft',
        sourceRevision: 0,
    });
    expect((await request(version, owner, 'DELETE')).status).toBe(204);
    expect((await request(version, owner)).status).toBe(404);
    expect(await (await request(variant, owner)).json()).toMatchObject({
        draftText: 'Edited draft',
        revision: 1,
    });

    expect((await request(variant, stranger, 'DELETE')).status).toBe(404);
    expect((await request(variant, owner, 'DELETE')).status).toBe(204);
    expect((await request(variant, owner)).status).toBe(404);
    expect(await (await request(scripts, owner)).json()).toMatchObject({
        data: [{ id: another.id }],
    });
    expect(
        await test.container.db.all(sql`select id from script_versions where variant_id = ${id}`),
    ).toEqual([]);
    expect(await (await request(`${idea}/attachments`, owner)).json()).toMatchObject({
        data: [{ variantId: null, name: 'voice.mp3' }],
    });
    expect(await (await request(`${idea}/animations`, owner)).json()).toMatchObject({
        data: [{ variantId: null, label: 'Storyboard' }],
    });
});
