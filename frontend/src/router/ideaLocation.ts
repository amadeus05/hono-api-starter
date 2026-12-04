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
