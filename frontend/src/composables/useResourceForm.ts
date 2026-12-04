import {
    computed,
    onScopeDispose,
    ref,
    toValue,
    watch,
    type MaybeRefOrGetter,
    type Ref,
} from 'vue';
import type { ZodType } from 'zod';
import type { CrudApi, ResourceId } from '../api/crud';
import { ApiError } from '../api/http';
import { apiFieldErrors, zodErrors, type FormErrors } from '../validation/errors';
import { withPageLoading } from './usePageLoader';

type FormOptions<T, TForm, TParsed, TStore, TUpdate> = {
    id: MaybeRefOrGetter<ResourceId | null>;
    defaults: () => TForm;
    fromEntity: (entity: T) => TForm;
    schema: ZodType<TParsed, TForm>;
    toStore: (form: TParsed) => TStore;
    toUpdate: (form: TParsed) => TUpdate;
    mapField?: (field: string) => string;
};

export function useResourceForm<
    T,
    TForm extends object,
    TParsed,
    TStore,
    TUpdate,
    TQuery extends object,
>(
    api: CrudApi<T, TStore, TUpdate, TQuery>,
    options: FormOptions<T, TForm, TParsed, TStore, TUpdate>,
) {
    const form = ref(options.defaults()) as Ref<TForm>;
    const ready = ref(false);
    const loading = ref(false);
    const saving = ref(false);
    const loadError = ref('');
    const error = ref('');
    const errors = ref<FormErrors>({});
    const id = computed(() => toValue(options.id));
    const isEdit = computed(() => id.value !== null);
    let active: AbortController | undefined;

    async function load() {
        active?.abort();
        const context = new AbortController();
        active = context;
        const requestedId = id.value;
        form.value = options.defaults();
        ready.value = requestedId === null;
        loading.value = requestedId !== null;
        saving.value = false;
        loadError.value = '';
        error.value = '';
        errors.value = {};
        if (requestedId === null) return;
        try {
            const entity = await withPageLoading(() =>
                api.show(requestedId, { signal: context.signal }),
            );
            if (context.signal.aborted || requestedId !== id.value) return;
            form.value = options.fromEntity(entity);
            ready.value = true;
        } catch (failure) {
            if (!context.signal.aborted) {
                loadError.value =
                    failure instanceof Error ? failure.message : 'Не удалось открыть запись.';
            }
        } finally {
            if (active === context && !context.signal.aborted) loading.value = false;
        }
    }

    async function save(): Promise<T | undefined> {
        const context = active;
        if (!ready.value || saving.value || !context) return;
        const requestedId = id.value;
        error.value = '';
        const parsed = options.schema.safeParse(form.value);
        errors.value = parsed.success ? {} : zodErrors(parsed.error.issues);
        if (!parsed.success) return;

        saving.value = true;
        const isCurrent = () => !context.signal.aborted && requestedId === id.value;
        try {
            const request = { signal: context.signal };
            const result =
                requestedId === null
                    ? await api.store(options.toStore(parsed.data), request)
                    : await api.update(requestedId, options.toUpdate(parsed.data), request);
            return isCurrent() ? result : undefined;
        } catch (failure) {
            if (!isCurrent()) return;
            if (failure instanceof ApiError && failure.status === 422) {
                errors.value = apiFieldErrors(failure.fieldErrors, options.mapField);
            }
            if (!Object.keys(errors.value).length) {
                error.value =
                    failure instanceof Error ? failure.message : 'Не удалось сохранить запись.';
            }
        } finally {
            if (isCurrent()) saving.value = false;
        }
    }

    watch(
        id,
        () => {
            void load();
        },
        { immediate: true },
    );
    onScopeDispose(() => active?.abort());
    return {
        form,
        loading,
        ready,
        isEdit,
        loadError,
        error,
        errors,
        saving,
        load,
        save,
        clearError(field: string) {
            delete errors.value[field];
        },
    };
}
