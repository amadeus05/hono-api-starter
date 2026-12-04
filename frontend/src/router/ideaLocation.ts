import type { Router } from 'vue-router';
import { Routes } from './routes';

export function ideaId(value: unknown) {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return;
    const id = Number(value);
    return id > 0 && Number.isSafeInteger(id) ? id : undefined;
}

export function libraryLocation(router: Router, from: unknown) {
    if (typeof from === 'string') {
        const path = from.startsWith('/?') ? '/ideas' + from.slice(1) : from;
        if (path !== '/ideas' && !path.startsWith('/ideas?')) return { name: Routes.library };
        const route = router.resolve(path);
        if (route.name === Routes.library) return { name: Routes.library, query: route.query };
    }
    return { name: Routes.library };
}
