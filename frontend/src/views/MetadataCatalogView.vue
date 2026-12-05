<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue';
import { Layers3, Pencil, Plus, Search, Tag as TagIcon, Trash2 } from '@lucide/vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import type { ErrorText } from '../api/http';
import { createMetadataApi } from '../api/metadataApi';
import { useSession } from '../composables/useSession';
import { toast } from '../composables/useToast';
import { describeError, translateError } from '../format/apiErrors';
import { fieldDraft, kindLabels, parseField } from '../components/metadata/fieldDraft';
import type { Field, Tag, TagDraft } from '../models/Idea.model';
import AppDialog from '../components/ui/AppDialog.vue';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseSearchField from '../components/ui/BaseSearchField.vue';
import ConfirmDialog from '../components/ui/ConfirmDialog.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import FieldDefinitionInputs from '../components/metadata/FieldDefinitionInputs.vue';
import TagFields from '../components/metadata/TagFields.vue';
import '../styles/metadata.css';

type Entry = Field | Tag;
const props = defineProps<{ kind: 'tags' | 'fields' }>();
const route = useRoute();
const router = useRouter();
const { profile } = useSession();
const api = computed(() => createMetadataApi(!profile.value));
const fields = computed(() => props.kind === 'fields');
const title = computed(() => (fields.value ? 'Кастомные поля' : 'Теги'));
const addLabel = computed(() => (fields.value ? 'Добавить поле' : 'Добавить тег'));

const entries = shallowRef<Entry[]>([]);
const loading = ref(true);
const loadFailed = ref(false);
const attempt = ref(0);
const editorOpen = ref(false);
const deleteOpen = ref(false);
const busy = ref(false);
const editing = shallowRef<Entry>();
const deleting = shallowRef<Entry>();
const field = ref(fieldDraft());
const tag = ref<TagDraft>({ name: '', color: 'violet' });
const fieldErrors = ref<ReturnType<typeof parseField>['errors']>({});
const tagError = ref<ErrorText>();
const saveError = ref<ErrorText>();
const fieldConflict = ref<ErrorText>();
const fieldMessages = computed(() =>
    fieldConflict.value
        ? { ...fieldErrors.value, name: translateError(fieldConflict.value) }
        : fieldErrors.value,
);
const formId = useId();

const search = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''));
const normalize = (value: string) => value.trim().normalize('NFKC').toLowerCase();
const matches = computed(() => {
    const query = normalize(search.value);
    return [...entries.value]
        .filter((entry) => normalize(entry.name).includes(query))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
});

function isField(entry: Entry): entry is Field {
    return 'kind' in entry;
}

function setSearch(value: string) {
    void router.replace({ query: { ...route.query, q: value || undefined } });
}

watch(
    [() => props.kind, api, attempt],
    async ([_kind, catalog], _previous, onCleanup) => {
        const request = new AbortController();
        onCleanup(() => request.abort());
        loading.value = true;
        loadFailed.value = false;
        entries.value = [];
        editorOpen.value = false;
        deleteOpen.value = false;

        try {
            const result = await (fields.value
                ? catalog.listFields(request.signal)
                : catalog.listTags(request.signal));
            if (!request.signal.aborted) entries.value = result.data;
        } catch {
            if (!request.signal.aborted) loadFailed.value = true;
        } finally {
            if (!request.signal.aborted) loading.value = false;
        }
    },
    { immediate: true },
);

function openEditor(entry?: Entry) {
    editing.value = entry;
    field.value = fieldDraft(entry && isField(entry) ? entry : undefined);
    tag.value =
        entry && !isField(entry)
            ? { name: entry.name, color: entry.color }
            : { name: '', color: 'violet' };
    clearErrors();
    editorOpen.value = true;
}

function clearErrors() {
    fieldErrors.value = {};
    tagError.value = undefined;
    saveError.value = undefined;
    fieldConflict.value = undefined;
}

async function save() {
    if (busy.value) return;
    clearErrors();
    const current = editing.value;
    const catalog = api.value;
    const parsed = parseField(field.value);
    const tagName = tag.value.name.trim();
    if (fields.value && Object.keys(parsed.errors).length) {
        fieldErrors.value = parsed.errors;
        return;
    }
    if (!fields.value && !tagName) {
        tagError.value = { code: 'REQUIRED' };
        return;
    }

    busy.value = true;
    try {
        let saved: Entry;
        if (fields.value) {
            if (current && isField(current)) {
                saved = await catalog.updateField(current.id, parsed.definition);
            } else {
                saved = await catalog.createField(parsed.definition);
            }
        } else {
            const data = { name: tagName, color: tag.value.color };
            saved = current
                ? await catalog.updateTag(current.id, data)
                : await catalog.createTag(data);
        }
        entries.value = [...entries.value.filter(({ id }) => id !== saved.id), saved];
        editorOpen.value = false;
        toast.success(
            fields.value
                ? current
                    ? 'Поле обновлено'
                    : 'Поле создано'
                : current
                  ? 'Тег обновлён'
                  : 'Тег создан',
            saved.name,
        );
    } catch (failure) {
        const issue = describeError(failure, 'SAVE_FAILED');
        if (issue.code === 'FIELD_NAME_CONFLICT') fieldConflict.value = issue;
        else if (issue.code === 'TAG_NAME_CONFLICT') tagError.value = issue;
        else saveError.value = issue;
    } finally {
        busy.value = false;
    }
}

function requestDelete(entry: Entry) {
    deleting.value = entry;
    deleteOpen.value = true;
}

async function remove() {
    const entry = deleting.value;
    if (!entry) return;
    busy.value = true;
    try {
        if (isField(entry)) await api.value.deleteField(entry.id);
        else await api.value.deleteTag(entry.id);
        entries.value = entries.value.filter(({ id }) => id !== entry.id);
        toast.success(isField(entry) ? 'Поле удалено' : 'Тег удалён', entry.name);
    } finally {
        busy.value = false;
    }
}

onBeforeRouteLeave(() => !busy.value);
onBeforeRouteUpdate(() => !busy.value);
</script>

<template>
    <section class="studio-page">
        <header class="page-heading">
            <div>
                <h1 class="page-title">{{ title }}</h1>
            </div>
        </header>
        <section class="studio-surface catalog-panel" :aria-label="title" :aria-busy="loading">
            <div class="library-toolbar catalog-toolbar">
                <BaseSearchField
                    :value="search"
                    :aria-label="'Поиск · ' + title"
                    placeholder="Найти по названию…"
                    wrapper-class="catalog-search"
                    maxlength="100"
                    @input="setSearch(($event.target as HTMLInputElement).value)"
                />
                <BaseButton :disabled="loading || loadFailed" @click="openEditor()">
                    <template #leading><Plus /></template>{{ addLabel }}
                </BaseButton>
            </div>

            <p v-if="loading" class="catalog-status muted-text" role="status">
                Загружаем справочник…
            </p>
            <EmptyState v-else-if="loadFailed" title="Не удалось загрузить справочник">
                <BaseButton variant="secondary" @click="attempt++">Повторить</BaseButton>
            </EmptyState>
            <EmptyState
                v-else-if="!matches.length"
                :title="
                    search.trim()
                        ? 'Ничего не найдено'
                        : fields
                          ? 'Полей пока нет'
                          : 'Тегов пока нет'
                "
            >
                <template #icon
                    ><Search v-if="search.trim()" /><Layers3 v-else-if="fields" /><TagIcon v-else
                /></template>
                <BaseButton v-if="search.trim()" variant="secondary" @click="setSearch('')"
                    >Сбросить поиск</BaseButton
                >
            </EmptyState>
            <ul v-else class="metadata-list catalog-entries">
                <li v-for="entry in matches" :key="entry.id" class="metadata-row">
                    <div class="catalog-entry-copy">
                        <template v-if="isField(entry)">
                            <strong>{{ entry.name }}</strong>
                            <small>
                                {{ kindLabels[entry.kind]
                                }}<template v-if="entry.options.length">
                                    ·
                                    {{
                                        entry.options.map(({ label }) => label).join(', ')
                                    }}</template
                                >
                            </small>
                        </template>
                        <span v-else class="idea-tag catalog-tag" :data-color="entry.color">{{
                            entry.name
                        }}</span>
                    </div>
                    <div class="metadata-row-actions">
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            :aria-label="
                                'Редактировать ' + (fields ? 'поле ' : 'тег ') + entry.name
                            "
                            :disabled="busy"
                            @click="openEditor(entry)"
                            ><template #leading><Pencil /></template
                        ></BaseButton>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            :aria-label="'Удалить ' + (fields ? 'поле ' : 'тег ') + entry.name"
                            :disabled="busy"
                            @click="requestDelete(entry)"
                            ><template #leading><Trash2 /></template
                        ></BaseButton>
                    </div>
                </li>
            </ul>
        </section>

        <AppDialog
            v-model="editorOpen"
            :title="
                editing
                    ? fields
                        ? 'Редактировать поле'
                        : 'Редактировать тег'
                    : fields
                      ? 'Новое поле'
                      : 'Новый тег'
            "
            :description="
                editing && isField(editing)
                    ? 'Изменения применятся везде, где используется это поле.'
                    : 'Доступно для идей, сценариев и материалов.'
            "
            :side="fields ? 'right' : 'left'"
            :busy="busy"
            :error-language="Boolean(fieldConflict || tagError || saveError)"
        >
            <form :id="formId" class="dialog-form" novalidate @submit.prevent="save">
                <FieldDefinitionInputs
                    v-if="fields"
                    v-model="field"
                    :errors="fieldMessages"
                    :disabled="busy"
                    @change="clearErrors"
                />
                <TagFields
                    v-else
                    v-model="tag"
                    :error="tagError ? translateError(tagError) : ''"
                    :disabled="busy"
                    @change="clearErrors"
                />
                <p v-if="saveError" class="studio-alert" role="alert">
                    {{ translateError(saveError) }}
                </p>
            </form>
            <template #footer>
                <BaseButton variant="secondary" :disabled="busy" @click="editorOpen = false"
                    >Отмена</BaseButton
                >
                <BaseButton type="submit" :form="formId" :loading="busy">{{
                    editing ? 'Сохранить' : 'Создать'
                }}</BaseButton>
            </template>
        </AppDialog>

        <ConfirmDialog
            v-model="deleteOpen"
            :title="fields ? 'Удалить поле?' : 'Удалить тег?'"
            :description="
                fields
                    ? 'Поле «' +
                      deleting?.name +
                      '» и его значения исчезнут из всех идей, сценариев и материалов.'
                    : 'Тег «' + deleting?.name + '» исчезнет из всех идей, сценариев и материалов.'
            "
            :confirm-label="fields ? 'Удалить поле' : 'Удалить тег'"
            :failure-message="fields ? 'Не удалось удалить поле.' : 'Не удалось удалить тег.'"
            :action="remove"
        />
    </section>
</template>
