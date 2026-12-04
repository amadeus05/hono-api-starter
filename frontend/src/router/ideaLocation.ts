import type { Router } from 'vue-router';
import { Routes } from './routes';

export function ideaId(value: unknown) {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return;
    const id = Number(value);
    return id > 0 && Number.isSafeInteger(id) ? id : undefined;
}

export function libraryLocation(router: Router, from: unknown) {
    if (typeof from === 'string' && (from === '/' || from.startsWith('/?'))) {
        const route = router.resolve(from);
        if (route.name === Routes.library) return { name: Routes.library, query: route.query };
    }
    return { name: Routes.library };
}

export function legacyIdeaUrl(id: number, query: Record<string, string | undefined>) {
    const origin = import.meta.env.DEV
        ? import.meta.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8787'
        : window.location.origin;

    const url = new URL('/', origin);
    url.searchParams.set('idea', String(id));
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) url.searchParams.set(key, value);
    }
    return url.href;
}
