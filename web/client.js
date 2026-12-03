export const stages = {
    inbox: 'Входящие',
    writing: 'Сценарий',
    ready: 'Готово к анимации',
    producing: 'В производстве',
    published: 'Опубликовано',
};

export class ApiError extends Error {
    constructor(status, data) {
        super(data.message || 'Не удалось выполнить запрос.');
        this.status = status;
        this.data = data;
    }
}

export async function request(path, { token, method = 'GET', body } = {}) {
    const response = await fetch(`/api/v1${path}`, {
        method,
        headers: {
            ...(token && { Authorization: `Bearer ${token}` }),
            ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return;
    const data = await response.json();
    if (!response.ok) throw new ApiError(response.status, data);
    return data;
}

export function liveClient(token) {
    const get = (path) => request(path, { token });
    const write = (path, method, body) => request(path, { token, method, body });
    const idea = (id) => `/ideas/${id}`;
    const scripts = (id) => `${idea(id)}/scripts`;
    const script = (id, sid) => `${scripts(id)}/${sid}`;
    const versions = (id, sid) => `${script(id, sid)}/versions`;
    const version = (id, sid, vid) => `${versions(id, sid)}/${vid}`;
    return {
        list: (query) => get(`/ideas?${new URLSearchParams(query)}`),
        idea: (id) => get(idea(id)),
        createIdea: (body) => write('/ideas', 'POST', body),
        updateIdea: (id, body) => write(idea(id), 'PATCH', body),
        deleteIdea: (id) => write(idea(id), 'DELETE'),
        scripts: (id) => get(scripts(id)),
        createScript: (id, body) => write(scripts(id), 'POST', body),
        script: (id, sid) => get(script(id, sid)),
        save: (id, sid, body) => write(script(id, sid), 'PATCH', body),
        versions: (id, sid) => get(versions(id, sid)),
        version: (id, sid, vid) => get(version(id, sid, vid)),
        snapshot: (id, sid, body) => write(versions(id, sid), 'POST', body),
        restore: (id, sid, vid, body) => write(`${version(id, sid, vid)}/restore`, 'POST', body),
    };
}

export function demoClient() {
    const date = (day) => new Date(2026, 11, day, 12).toISOString();
    const ideas = [
        [
            'Что, если Луна исчезнет?',
            'Мир просыпается без Луны. Первые часы тишины, а затем океан начинает жить по своим правилам.',
            'writing',
        ],
        [
            'Гравитация наоборот',
            'Всё, что когда-либо упало, вдруг устремляется в небо. Один человек пытается удержать свой город.',
            'inbox',
        ],
        [
            'Последний закат',
            'На Земле остаётся ровно один закат. Город собирается на крышах, чтобы увидеть, как уходит свет.',
            'ready',
        ],
        [
            'Минута длиной в год',
            'У всех часов в городе замирает секундная стрелка. Только один человек замечает, как много у него времени.',
            'inbox',
        ],
        [
            'Море над облаками',
            'Вода поднимается в небо и там становятся видны контуры островов, на которых ещё никто не был.',
            'producing',
        ],
        [
            'Город без теней',
            'Без теней город кажется плоским. Одна девочка замечает свою тень в окне напротив.',
            'published',
        ],
    ].map(([workingTitle, premise, status], i) => ({
        id: i + 1,
        workingTitle,
        premise,
        status,
        notes: '',
        updatedAt: date(2 - i),
        createdAt: date(2 - i),
    }));
    const scripts = [
        {
            id: 1,
            ideaId: 1,
            label: 'Основной сценарий',
            revision: 0,
            draftText:
                'ИНТ. КУХНЯ — НОЧЬ\n\nЗа окном непривычно темно. Маша ставит стакан на подоконник и открывает шторы.\n\nЛуны нет. На её месте — пустой участок неба.\n\nМАША\nТы тоже это видишь?',
        },
    ];
    const versions = [];
    let nextId = 7;
    const now = () => new Date().toISOString();
    function find(items, id) {
        const item = items.find((item) => item.id === id);
        if (!item) throw new ApiError(404, { message: 'Запись не найдена.' });
        return item;
    }
    const script = (id, sid) =>
        find(
            scripts.filter((item) => item.ideaId === id),
            sid,
        );
    const version = (sid, vid) =>
        find(
            versions.filter((item) => item.variantId === sid),
            vid,
        );
    function check(item, revision) {
        if (item.revision !== revision) throw new ApiError(409, { code: 'REVISION_CONFLICT' });
    }
    function snapshot(item, label) {
        const saved = {
            id: nextId++,
            variantId: item.id,
            label,
            body: item.draftText,
            createdAt: now(),
            sourceRevision: item.revision,
        };
        versions.unshift(saved);
        return saved;
    }
    return {
        async list({
            search = '',
            status,
            sort_by: order,
            sort_direction: direction,
            page,
            perPage,
        }) {
            const term = search.toLowerCase();
            const data = ideas
                .filter(
                    (item) =>
                        (!status || item.status === status) &&
                        [item.workingTitle, item.premise].some((value) =>
                            value.toLowerCase().includes(term),
                        ),
                )
                .sort(
                    (a, b) =>
                        (direction === 'asc' ? 1 : -1) * a[order].localeCompare(b[order], 'ru') ||
                        b.id - a.id,
                );
            return {
                data: structuredClone(data.slice((page - 1) * perPage, page * perPage)),
                meta: { total: data.length, lastPage: Math.ceil(data.length / perPage) },
            };
        },
        async idea(id) {
            return { ...find(ideas, id) };
        },
        async createIdea(body) {
            const item = {
                premise: '',
                notes: '',
                status: 'inbox',
                ...body,
                id: nextId++,
                createdAt: now(),
                updatedAt: now(),
            };
            ideas.push(item);
            return { ...item };
        },
        async updateIdea(id, body) {
            return { ...Object.assign(find(ideas, id), body, { updatedAt: now() }) };
        },
        async deleteIdea(id) {
            ideas.splice(ideas.indexOf(find(ideas, id)), 1);
        },
        async scripts(id) {
            return { data: structuredClone(scripts.filter((item) => item.ideaId === id)) };
        },
        async createScript(id, body) {
            const item = { draftText: '', ...body, id: nextId++, ideaId: id, revision: 0 };
            scripts.push(item);
            return { ...item };
        },
        async script(id, sid) {
            return { ...script(id, sid) };
        },
        async save(id, sid, { revision, ...changes }) {
            const item = script(id, sid);
            check(item, revision);
            return { ...Object.assign(item, changes, { revision: revision + 1 }) };
        },
        async versions(id, sid) {
            script(id, sid);
            return {
                data: versions
                    .filter((item) => item.variantId === sid)
                    .map(({ body, ...item }) => item),
            };
        },
        async version(id, sid, vid) {
            script(id, sid);
            return { ...version(sid, vid) };
        },
        async snapshot(id, sid, { revision, label }) {
            const item = script(id, sid);
            check(item, revision);
            return { ...snapshot(item, label) };
        },
        async restore(id, sid, vid, { revision }) {
            const item = script(id, sid);
            const saved = version(sid, vid);
            check(item, revision);
            snapshot(item, 'Before restore');
            return { ...Object.assign(item, { draftText: saved.body, revision: revision + 1 }) };
        },
    };
}
