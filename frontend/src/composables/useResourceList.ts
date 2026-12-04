import {
    computed,
    onScopeDispose,
    ref,
    shallowRef,
    toValue,
    watch,
    type MaybeRefOrGetter,
} from 'vue';
import type { PaginatedQuery } from '../api/crud';
import type { ErrorText } from '../api/http';
import type { Paginator } from '../api/pagination';
import { describeError, translateError } from '../format/apiErrors';
import { withPageLoading } from './usePageLoader';

export function useResourceList<T, TQuery extends PaginatedQuery>(
    index: (query: TQuery, options?: { signal?: AbortSignal }) => Promise<Paginator<T>>,
    query: MaybeRefOrGetter<TQuery>,
    goToPage: (page: number) => Promise<unknown>,
) {
    const data = shallowRef<Paginator<T>>();
    const loading = ref(true);
    const loadFailure = ref<ErrorText>();
    const error = computed(() => (loadFailure.value ? translateError(loadFailure.value) : ''));
    let active: AbortController | undefined;

    async function reload() {
        active?.abort();
        const request = new AbortController();
        active = request;
        const current = { ...toValue(query) };
        loading.value = true;
        loadFailure.value = undefined;
        try {
            const result = await withPageLoading(() => index(current, { signal: request.signal }));
            if (request.signal.aborted) return;
            const lastPage = Math.max(result.meta.lastPage, 1);
            if (current.page > lastPage) {
                await goToPage(lastPage);
                return;
            }
            data.value = result;
        } catch (failure) {
            if (!request.signal.aborted) {
                loadFailure.value = describeError(failure, 'LOAD_FAILED');
            }
        } finally {
            if (active === request && !request.signal.aborted) loading.value = false;
        }
    }

    watch(
        () => JSON.stringify(toValue(query)),
        () => {
            void reload();
        },
        { immediate: true },
    );
    onScopeDispose(() => active?.abort());
    return { data, loading, error, reload };
}
