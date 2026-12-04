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

function scope(value: LocationQueryValue | LocationQueryValue[] | undefined) {
    return value === 'attachment' || value === 'script' ? value : 'idea';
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
            tagScope: tagId ? scope(current.tagScope) : undefined,
            fieldId,
            fieldScope: fieldId ? scope(current.fieldScope) : undefined,
            fieldValue,
            fieldMin: fieldId && !fieldValue ? term(current.fieldMin, 50) : undefined,
            fieldMax: fieldId && !fieldValue ? term(current.fieldMax, 50) : undefined,
        };
    });
    const view = computed(() => (route.query.layout === 'grid' ? 'grid' : 'list'));

    function navigate(patch: LocationQueryRaw, replace = false) {
        return router[replace ? 'replace' : 'push']({
            name: Routes.library,
            query: { ...route.query, ...patch },
        });
    }

    function ideaRoute(id: number, demo = false, script?: number) {
        const from = router.resolve({ name: Routes.library, query: route.query }).fullPath;
        return {
            name: Routes.idea,
            params: { id },
            query: {
                demo: demo ? '1' : undefined,
                from: from.includes('?') ? from : undefined,
                script,
            },
        };
    }

    return { query, view, navigate, ideaRoute };
}
