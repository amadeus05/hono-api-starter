const libraryKeys = [
    'search',
    'status',
    'page',
    'size',
    'sort',
    'layout',
    'tagId',
    'tagScope',
    'fieldId',
    'fieldScope',
    'fieldValue',
    'fieldMin',
    'fieldMax',
];

function positiveId(value: string | null) {
    if (!value || !/^\d+$/.test(value)) return undefined;
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

function librarySource(query: URLSearchParams, idea: number) {
    const direct = query.get('from');
    if (isLibrarySource(direct)) return direct;

    const returnTo = query.get('returnTo');
    const match = returnTo?.match(/^\/studio\/ideas\/(\d+)\?(.*)$/);
    if (match && positiveId(match[1]) === idea) {
        const from = new URLSearchParams(match[2]).get('from');
        if (isLibrarySource(from)) return from;
    }
}

function isLibrarySource(path: string | null): path is string {
    return Boolean(
        path && (path === '/ideas' || path.startsWith('/ideas?') || path.startsWith('/?')),
    );
}

export function studioEntryPath(query: URLSearchParams) {
    const idea = positiveId(query.get('idea'));
    const params = new URLSearchParams();
    if (idea === undefined) {
        for (const key of libraryKeys) {
            const value = query.get(key);
            if (value) params.set(key, value);
        }
    } else {
        const script = positiveId(query.get('script'));
        if (script !== undefined) params.set('script', String(script));
        if (query.get('view') === 'materials') {
            params.set('view', 'materials');
            if (query.get('section') === 'animations') params.set('section', 'animations');
        } else if (query.get('versions') === '1') {
            params.set('versions', '1');
        }
        if (query.get('edit') === '1') params.set('edit', '1');
        if (query.get('demo') === '1') params.set('demo', '1');
        const from = librarySource(query, idea);
        if (from) params.set('from', from);
    }

    const search = params.toString();
    const path = idea === undefined ? (search ? 'ideas' : '') : 'ideas/' + idea;
    return '/studio/' + path + (search ? '?' + search : '');
}
