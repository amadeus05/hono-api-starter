import { computed } from 'vue';
import { useRoute, useRouter, type LocationQueryRaw, type LocationQueryValue } from 'vue-router';
import { stageOptions, sortOptions, type IdeaQuery } from '../models/Idea.model';
import { Routes } from '../router/routes';

export const pageSizes = [6, 15, 30, 60];

function positive(value?: LocationQueryValue | LocationQueryValue[]) {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return;
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

function term(value: LocationQueryValue | LocationQueryValue[] | undefined, length: number) {
    return typeof value === 'string' ? value.trim().slice(0, length) || undefined : undefined;
}

export function useLibraryLocation() {
    const route = useRoute();
    const router = useRouter();
    const query = computed<IdeaQuery>(() => {
        const current = route.query;
        const size = positive(current.size) || 15;
        const tagId = positive(current.tagId);
        const fieldId = positive(current.fieldId);
        const fieldValue = fieldId ? term(current.fieldValue, 1000) : undefined;
        const sort = sortOptions.find(({ value }) => value === current.sort)?.value || 'updatedAt';

        return {
            page: Math.min(positive(current.page) || 1, 1_000_000),
            perPage: pageSizes.includes(size) ? size : 15,
            search: term(current.search, 100),
            status: stageOptions.find(({ value }) => value === current.status)?.value,
            sort_by: sort,
            sort_direction: sort === 'workingTitle' ? 'asc' : 'desc',
            tagId,
            tagScope: tagId
                ? current.tagScope === 'attachment'
                    ? 'attachment'
                    : 'idea'
                : undefined,
            fieldId,
            fieldScope: fieldId
                ? current.fieldScope === 'attachment'
                    ? 'attachment'
                    : 'idea'
                : undefined,
            fieldValue,
            fieldMin: fieldId && !fieldValue ? term(current.fieldMin, 50) : undefined,
            fieldMax: fieldId && !fieldValue ? term(current.fieldMax, 50) : undefined,
        };
    });
    const view = computed(() => (route.query.layout === 'list' ? 'list' : 'grid'));

    function navigate(patch: LocationQueryRaw, replace = false) {
        return router[replace ? 'replace' : 'push']({
            name: Routes.library,
            query: { ...route.query, ...patch },
        });
    }

    function editorUrl(id: number, demo = false) {
        const origin = import.meta.env.DEV
            ? import.meta.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8787'
            : window.location.origin;
        const url = new URL('/', origin);
        url.searchParams.set('idea', String(id));
        if (demo) url.searchParams.set('demo', '1');
        if (!import.meta.env.DEV) {
            url.searchParams.set(
                'returnTo',
                router.resolve({ name: Routes.library, query: route.query }).href,
            );
        }
        return url.href;
    }

    return { query, view, navigate, editorUrl };
}
