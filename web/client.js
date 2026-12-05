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

export function uploadFile(url, token, file, onProgress, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.setRequestHeader('Accept', 'application/json');
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.responseType = 'json';
        xhr.upload.addEventListener('progress', (event) => onProgress?.(event.loaded, false));
        xhr.upload.addEventListener('load', () => onProgress?.(file.size, true));
        xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300 && xhr.response) resolve(xhr.response);
            else
                reject(
                    new ApiError(xhr.status, xhr.response || { message: 'Сервер не принял файл.' }),
                );
        });
        xhr.addEventListener('error', () =>
            reject(new Error('Связь прервалась при загрузке файла.')),
        );
        xhr.addEventListener('abort', () =>
            reject(signal?.reason ?? new Error('Загрузка файла прервана.')),
        );
        const abort = () => xhr.abort();
        signal?.addEventListener('abort', abort, { once: true });
        xhr.addEventListener('loadend', () => signal?.removeEventListener('abort', abort), {
            once: true,
        });
        xhr.send(file);
    });
}

export function liveClient(token) {
    const get = (path) => request(path, { token });
    const write = (path, method, body) => request(path, { token, method, body });
    const upload = (path, file, onProgress) =>
        uploadFile(`/api/v1${path}`, token, file, onProgress);
    const idea = (id) => `/ideas/${id}`;
    const attachments = (id) => `${idea(id)}/attachments`;
    const animations = (id) => `${idea(id)}/animations`;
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
        animations: (id) => get(animations(id)),
        createAnimation: (id, body) => write(animations(id), 'POST', body),
        uploadAnimation: (id, animationId, file, note, onProgress) =>
            upload(
                `${animations(id)}/${animationId}/versions?${new URLSearchParams({ name: file.name, note })}`,
                file,
                onProgress,
            ),
        setCurrentAnimation: (id, animationId, versionId) =>
            write(`${animations(id)}/${animationId}/versions/${versionId}/current`, 'PUT'),
        attachments: (id) => get(attachments(id)),
        uploadAttachment: (id, file, variantId, onProgress) =>
            upload(
                `${attachments(id)}?${new URLSearchParams({ name: file.name, ...(variantId && { variantId }) })}`,
                file,
                onProgress,
            ),
        updateAttachment: (id, attachmentId, body) =>
            write(`${attachments(id)}/${attachmentId}`, 'PATCH', body),
        deleteAttachment: (id, attachmentId) =>
            write(`${attachments(id)}/${attachmentId}`, 'DELETE'),
        setAttachmentTags: (id, attachmentId, tagIds) =>
            write(`${attachments(id)}/${attachmentId}/tags`, 'PUT', { tagIds }),
        setAttachmentFields: (id, attachmentId, values, newFields = [], edits = {}) =>
            write(`${attachments(id)}/${attachmentId}/fields`, 'PUT', {
                values,
                newFields,
                ...edits,
            }),
        tags: () => get('/tags'),
        createTag: (body) => write('/tags', 'POST', body),
        updateTag: (id, body) => write(`/tags/${id}`, 'PATCH', body),
        deleteTag: (id) => write(`/tags/${id}`, 'DELETE'),
        setIdeaTags: (id, tagIds) => write(`${idea(id)}/tags`, 'PUT', { tagIds }),
        fields: () => get('/fields'),
        createField: (body) => write('/fields', 'POST', body),
        renameField: (id, name) => write(`/fields/${id}`, 'PATCH', { name }),
        deleteField: (id) => write(`/fields/${id}`, 'DELETE'),
        setIdeaFields: (id, values, newFields = [], edits = {}) =>
            write(`${idea(id)}/fields`, 'PUT', { values, newFields, ...edits }),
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
    const tags = [
        { id: 1, name: 'Космос', color: 'violet' },
        { id: 2, name: 'Мистика', color: 'pink' },
        { id: 3, name: 'Фантастика', color: 'blue' },
    ];
    const assignments = new Map([
        [1, [1, 3]],
        [2, [3]],
        [6, [2]],
    ]);
    const narratorOptions = [
        { id: '00000000-0000-4000-8000-000000000001', label: 'Маша' },
        { id: '00000000-0000-4000-8000-000000000002', label: 'Саша' },
    ];
    const fieldCatalog = [
        { id: 1, name: 'Длительность, сек', kind: 'number', options: [] },
        { id: 2, name: 'Диктор', kind: 'select', options: narratorOptions },
    ];
    const fieldValues = new Map([
        [1, { 1: 90, 2: narratorOptions[0].id }],
        [2, { 1: 120 }],
    ]);
    const attachments = [];
    const materialTags = new Map();
    const materialFields = new Map();
    const scriptFields = new Map();
    const presentAttachment = (item) => ({
        ...item,
        tags: tags
            .filter((tag) => materialTags.get(item.id)?.includes(tag.id))
            .map((tag) => ({ ...tag })),
        fields: { ...materialFields.get(item.id) },
    });
    function removeAttachment(item) {
        URL.revokeObjectURL(item.url);
        attachments.splice(attachments.indexOf(item), 1);
        materialTags.delete(item.id);
        materialFields.delete(item.id);
    }
    const presentIdea = (idea) => ({
        ...idea,
        titleVariants: [...(idea.titleVariants ?? [])],
        fields: { ...fieldValues.get(idea.id) },
        tags: tags
            .filter((tag) => assignments.get(idea.id)?.includes(tag.id))
            .map((tag) => ({ ...tag })),
    });
    let nextId = 7;
    const now = () => new Date().toISOString();
    const normalize = (name) => name.trim().normalize('NFKC').toLowerCase();
    function otherTitles(primary, titles) {
        const seen = new Set([normalize(primary)]);
        const variants = [];
        for (const title of titles) {
            const name = title.trim();
            const key = normalize(name);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            variants.push(name);
        }
        if (variants.length > 100) throw new ApiError(422, { code: 'TITLE_VARIANTS_LIMIT' });
        return variants;
    }
    function validateTag(name, id) {
        if (!name.trim()) throw new ApiError(422, { message: 'Введи название тега.' });
        if (tags.some((tag) => tag.id !== id && normalize(tag.name) === normalize(name))) {
            throw new ApiError(409, { code: 'TAG_NAME_CONFLICT' });
        }
    }
    function validateFieldName(name, id, catalog = fieldCatalog) {
        if (!name.trim()) throw new ApiError(422, { message: 'Введи название поля.' });
        if (catalog.some((field) => field.id !== id && normalize(field.name) === normalize(name))) {
            throw new ApiError(409, { code: 'FIELD_NAME_CONFLICT' });
        }
    }

    function optionFor(options, value) {
        return (
            options.find(({ id }) => id === value) ?? options.find(({ label }) => label === value)
        );
    }

    function prepareField({ name, kind, options = [] }, id = nextId, catalog = fieldCatalog) {
        validateFieldName(name, id, catalog);
        const previous = catalog.find((field) => field.id === id)?.options ?? [];
        const prepared = options.map((option) =>
            typeof option === 'string'
                ? { id: optionFor(previous, option)?.id ?? crypto.randomUUID(), label: option }
                : { ...option },
        );
        if (
            kind === 'select' &&
            (!prepared.length ||
                prepared.some(({ label }) => !label.trim()) ||
                new Set(prepared.map(({ label }) => normalize(label))).size !== prepared.length ||
                new Set(prepared.map(({ id }) => id)).size !== prepared.length)
        ) {
            throw new ApiError(422, { message: 'Добавь варианты выбора без повторов.' });
        }
        return { id, name: name.trim(), kind, options: prepared };
    }

    function matchesField(item, { fieldId, fieldValue, fieldMin, fieldMax }) {
        if (!fieldId) return true;
        const value = item.fields[fieldId];
        if (value === undefined) return false;
        const field = find(fieldCatalog, fieldId);
        if (fieldValue !== undefined) {
            if (field.kind === 'select') return value === optionFor(field.options, fieldValue)?.id;
            return field.kind === 'text' || field.kind === 'link'
                ? normalize(value).includes(normalize(fieldValue))
                : String(value) === fieldValue;
        }
        const boundary = (text) => (field.kind === 'number' ? Number(text) : text);
        return (
            (fieldMin === undefined || value >= boundary(fieldMin)) &&
            (fieldMax === undefined || value <= boundary(fieldMax))
        );
    }
    function filterIdea(
        item,
        { tagId, tagScope = 'idea', fieldScope = 'idea', ...fieldFilter },
        term,
    ) {
        const materials = attachments
            .filter((file) => file.ideaId === item.id)
            .map(presentAttachment);
        const tagNames = [item, ...materials].flatMap((record) =>
            record.tags.map((tag) => tag.name),
        );
        if (
            ![item.workingTitle, item.premise, ...item.titleVariants, ...tagNames].some((text) =>
                normalize(text).includes(term),
            )
        )
            return;

        const filterTag = (scope) => tagId && tagScope === scope;
        const filterField = (scope) => fieldFilter.fieldId && fieldScope === scope;
        const matches = (scope, record) =>
            (!filterTag(scope) || record.tags.some((tag) => tag.id === tagId)) &&
            (!filterField(scope) || matchesField(record, fieldFilter));

        if (!matches('idea', item)) return;
        if (
            (filterTag('attachment') || filterField('attachment')) &&
            !materials.some((file) => matches('attachment', file))
        )
            return;
        if (!filterTag('script') && !filterField('script')) return item;

        const script = scripts.find(
            ({ id, ideaId }) =>
                ideaId === item.id &&
                matches('script', {
                    tags: assignedScriptTags(id),
                    fields: scriptFields.get(id) ?? {},
                }),
        );
        if (script) return { ...item, matchedScript: { id: script.id, label: script.label } };
    }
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
    const scriptAssignments = new Map();
    const assignedScriptTags = (id) =>
        tags
            .filter((tag) => scriptAssignments.get(id)?.includes(tag.id))
            .map((tag) => ({ ...tag }));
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
    const fieldStores = [fieldValues, materialFields, scriptFields];
    function checkFieldChange(old, field, values) {
        if (
            values.some(
                (entry) =>
                    Object.hasOwn(entry, field.id) &&
                    (old.kind !== field.kind ||
                        (field.kind === 'select' &&
                            !field.options.some(({ id }) => id === entry[field.id]))),
            )
        ) {
            throw new ApiError(409, { code: 'FIELD_IN_USE' });
        }
    }
    function applyFieldChanges(
        targetFields,
        id,
        updates,
        newFields = [],
        { editedFields = [], deletedFieldIds = [] } = {},
    ) {
        const values = { ...targetFields.get(id) };
        const otherValues = fieldStores.flatMap((store) =>
            [...store]
                .filter(([key]) => store !== targetFields || key !== id)
                .map(([, fields]) => fields),
        );
        const catalog = fieldCatalog.filter((field) => !deletedFieldIds.includes(field.id));
        for (const fieldId of deletedFieldIds) find(fieldCatalog, fieldId);
        function setValue(field, value) {
            if (value === null) delete values[field.id];
            else {
                const option =
                    field.kind === 'select' ? optionFor(field.options, value) : undefined;
                if (field.kind === 'select' && !option) {
                    throw new ApiError(422, { code: 'INVALID_FIELD_VALUE' });
                }
                if (
                    field.kind === 'link' &&
                    (typeof value !== 'string' ||
                        !/^https?:\/\//i.test(value) ||
                        !URL.canParse(value))
                ) {
                    throw new ApiError(422, { code: 'INVALID_FIELD_VALUE' });
                }
                values[field.id] = option?.id ?? value;
            }
        }
        for (const { fieldId, value } of updates) setValue(find(catalog, fieldId), value);
        for (const { fieldId, definition, value } of editedFields) {
            const old = find(catalog, fieldId);
            const field = prepareField(definition, fieldId, catalog);
            checkFieldChange(old, field, otherValues);
            setValue(field, value);
            catalog[catalog.indexOf(old)] = field;
        }
        let added = 0;
        for (const { definition, value } of newFields) {
            const field = prepareField(definition, nextId + added++, catalog);
            setValue(field, value);
            catalog.push(field);
        }
        fieldCatalog.splice(0, fieldCatalog.length, ...catalog);
        nextId += added;
        targetFields.set(id, values);
        for (const fieldId of deletedFieldIds) {
            for (const stored of [
                ...fieldValues.values(),
                ...materialFields.values(),
                ...scriptFields.values(),
            ])
                delete stored[fieldId];
        }
    }
    return {
        summarizeIdeas() {
            const counts = new Map();
            for (const { status } of ideas) counts.set(status, (counts.get(status) ?? 0) + 1);
            return { data: Array.from(counts, ([status, count]) => ({ status, count })) };
        },
        async list({
            search = '',
            status,
            tagId,
            tagScope,
            fieldId,
            fieldScope,
            fieldValue,
            fieldMin,
            fieldMax,
            sort_by: order,
            sort_direction: direction,
            page,
            perPage,
        }) {
            const term = normalize(search);
            const data = ideas
                .filter((item) => !status || item.status === status)
                .flatMap((idea) => {
                    const item = filterIdea(
                        presentIdea(idea),
                        { tagId, tagScope, fieldId, fieldScope, fieldValue, fieldMin, fieldMax },
                        term,
                    );
                    return item ? [item] : [];
                })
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
            return presentIdea(find(ideas, id));
        },
        async createIdea(body) {
            const item = {
                premise: '',
                notes: '',
                status: 'inbox',
                ...body,
                titleVariants: otherTitles(body.workingTitle, body.titleVariants ?? []),
                id: nextId++,
                createdAt: now(),
                updatedAt: now(),
            };
            ideas.push(item);
            return presentIdea(item);
        },
        async updateIdea(id, body) {
            const idea = find(ideas, id);
            const titleVariants = otherTitles(
                body.workingTitle ?? idea.workingTitle,
                body.titleVariants ?? idea.titleVariants ?? [],
            );
            return presentIdea(Object.assign(idea, body, { titleVariants, updatedAt: now() }));
        },
        async deleteIdea(id) {
            ideas.splice(ideas.indexOf(find(ideas, id)), 1);
            assignments.delete(id);
            fieldValues.delete(id);
            attachments.filter((item) => item.ideaId === id).forEach(removeAttachment);
        },
        async attachments(ideaId) {
            return {
                data: attachments.filter((item) => item.ideaId === ideaId).map(presentAttachment),
            };
        },
        async uploadAttachment(ideaId, file, variantId, onProgress) {
            const types = {
                png: 'image/png',
                jpg: 'image/jpeg',
                jpeg: 'image/jpeg',
                webp: 'image/webp',
                gif: 'image/gif',
                svg: 'image/svg+xml',
                mp3: 'audio/mpeg',
                mp4: 'video/mp4',
                webm: 'video/webm',
            };
            const extension = file.name.split('.').pop()?.toLowerCase();
            if (!Object.hasOwn(types, extension))
                throw new ApiError(415, { code: 'ATTACHMENT_FORMAT' });
            const mimeType = types[extension];
            const maxMiB =
                extension === 'svg'
                    ? 2
                    : extension === 'mp3'
                      ? 40
                      : mimeType.startsWith('video/')
                        ? 128
                        : 10;
            if (!file.size || file.size > maxMiB * 1024 * 1024) {
                throw new ApiError(413, { code: 'ATTACHMENT_TOO_LARGE', params: { maxMiB } });
            }
            const url = URL.createObjectURL(new Blob([file], { type: mimeType }));
            const item = {
                id: nextId++,
                ideaId,
                variantId: variantId ?? null,
                name: file.name,
                size: file.size,
                mimeType,
                url,
                downloadUrl: url,
                note: '',
                createdAt: now(),
            };
            attachments.unshift(item);
            onProgress?.(file.size, true);
            return presentAttachment(item);
        },
        async updateAttachment(ideaId, id, body) {
            return presentAttachment(
                Object.assign(
                    find(
                        attachments.filter((item) => item.ideaId === ideaId),
                        id,
                    ),
                    body,
                ),
            );
        },
        async deleteAttachment(ideaId, id) {
            removeAttachment(
                find(
                    attachments.filter((item) => item.ideaId === ideaId),
                    id,
                ),
            );
        },
        async setAttachmentTags(ideaId, id, tagIds) {
            const item = find(
                attachments.filter((file) => file.ideaId === ideaId),
                id,
            );
            tagIds.forEach((tagId) => find(tags, tagId));
            materialTags.set(id, [...new Set(tagIds)]);
            return presentAttachment(item);
        },
        async tags() {
            return {
                data: tags
                    .map((tag) => ({ ...tag }))
                    .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
            };
        },
        async createTag({ name, color }) {
            validateTag(name);
            const tag = { id: nextId++, name: name.trim(), color };
            tags.push(tag);
            return { ...tag };
        },
        async updateTag(id, { name, color }) {
            const tag = find(tags, id);
            validateTag(name, id);
            return { ...Object.assign(tag, { name: name.trim(), color }) };
        },
        async deleteTag(id) {
            tags.splice(tags.indexOf(find(tags, id)), 1);
        },
        async setIdeaTags(id, tagIds) {
            const idea = find(ideas, id);
            tagIds.forEach((id) => find(tags, id));
            assignments.set(id, [...new Set(tagIds)]);
            return presentIdea(idea);
        },
        async fields() {
            return { data: structuredClone(fieldCatalog) };
        },
        async createField({ name, kind, options }) {
            const field = prepareField({ name, kind, options });
            ++nextId;
            fieldCatalog.push(field);
            return structuredClone(field);
        },
        async renameField(id, name) {
            validateFieldName(name, id);
            return structuredClone(Object.assign(find(fieldCatalog, id), { name: name.trim() }));
        },
        async updateField(id, definition) {
            const current = find(fieldCatalog, id);
            const field = prepareField(definition, id);
            checkFieldChange(
                current,
                field,
                fieldStores.flatMap((store) => [...store.values()]),
            );
            return structuredClone(Object.assign(current, field));
        },
        async deleteField(id) {
            fieldCatalog.splice(fieldCatalog.indexOf(find(fieldCatalog, id)), 1);
            for (const values of fieldValues.values()) delete values[id];
            for (const values of materialFields.values()) delete values[id];
            for (const values of scriptFields.values()) delete values[id];
        },
        async setIdeaFields(id, updates, newFields, edits) {
            const idea = find(ideas, id);
            applyFieldChanges(fieldValues, id, updates, newFields, edits);
            return presentIdea(idea);
        },
        async setAttachmentFields(ideaId, id, updates, newFields, edits) {
            const item = find(
                attachments.filter((file) => file.ideaId === ideaId),
                id,
            );
            applyFieldChanges(materialFields, id, updates, newFields, edits);
            return presentAttachment(item);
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
            return {
                ...script(id, sid),
                tags: assignedScriptTags(sid),
                fields: { ...scriptFields.get(sid) },
            };
        },
        async setScriptFields(id, sid, values, newFields, edits) {
            script(id, sid);
            applyFieldChanges(scriptFields, sid, values, newFields, edits);
            return { data: { ...scriptFields.get(sid) } };
        },
        async setScriptTags(id, sid, tagIds) {
            script(id, sid);
            tagIds.forEach((tagId) => find(tags, tagId));
            scriptAssignments.set(sid, [...new Set(tagIds)]);
            return { data: assignedScriptTags(sid) };
        },
        async save(id, sid, { revision, ...changes }) {
            const item = script(id, sid);
            check(item, revision);
            return { ...Object.assign(item, changes, { revision: revision + 1 }) };
        },
        async renameScript(id, sid, label) {
            const item = script(id, sid);
            item.label = label;
            return { id: sid, label };
        },
        async deleteScript(id, sid) {
            const item = script(id, sid);
            scripts.splice(scripts.indexOf(item), 1);
            for (let index = versions.length - 1; index >= 0; index--) {
                if (versions[index].variantId === sid) versions.splice(index, 1);
            }
            for (const attachment of attachments) {
                if (attachment.variantId === sid) attachment.variantId = null;
            }
            scriptAssignments.delete(sid);
            scriptFields.delete(sid);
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
        async renameVersion(id, sid, vid, label) {
            script(id, sid);
            version(sid, vid).label = label;
            return { id: vid, label };
        },
        async deleteVersion(id, sid, vid) {
            script(id, sid);
            versions.splice(versions.indexOf(version(sid, vid)), 1);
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
