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
import type { ErrorText } from '../api/http';
import { describeError, translateError } from '../format/apiErrors';
import { apiFieldErrors, useFormErrors, zodErrors } from '../validation/errors';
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
    const loadFailure = ref<ErrorText>();
    const saveFailure = ref<ErrorText>();
    const loadError = computed(() => (loadFailure.value ? translateError(loadFailure.value) : ''));
    const error = computed(() => (saveFailure.value ? translateError(saveFailure.value) : ''));
    const { issues, errors, clearError } = useFormErrors();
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
        loadFailure.value = undefined;
        saveFailure.value = undefined;
        issues.value = {};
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
                loadFailure.value = describeError(failure, 'LOAD_FAILED');
            }
        } finally {
            if (active === context && !context.signal.aborted) loading.value = false;
        }
    }

    async function save(): Promise<T | undefined> {
        const context = active;
        if (!ready.value || saving.value || !context) return;
        const requestedId = id.value;
        saveFailure.value = undefined;
        const parsed = options.schema.safeParse(form.value);
        issues.value = parsed.success ? {} : zodErrors(parsed.error.issues);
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
            issues.value = apiFieldErrors(failure, options.mapField);
            if (!Object.keys(issues.value).length)
                saveFailure.value = describeError(failure, 'SAVE_FAILED');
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
        clearError,
    };
}
