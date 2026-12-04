<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Check, Pencil, Plus, Tag as TagIcon, Trash2 } from '@lucide/vue';
import type { MetadataApi } from '../../api/metadataApi';
import { toast } from '../../composables/useToast';
import type { Tag } from '../../models/Idea.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';
import '../../styles/metadata.css';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    title: string;
    assigned: Tag[];
    api: MetadataApi;
    apply: (ids: number[]) => Promise<void>;
}>();
const emit = defineEmits<{ tagChanged: [id: number, updated?: Tag] }>();
const colors = [
    { value: 'violet', label: 'Фиолетовый' },
    { value: 'blue', label: 'Синий' },
    { value: 'green', label: 'Зелёный' },
    { value: 'orange', label: 'Оранжевый' },
    { value: 'pink', label: 'Розовый' },
    { value: 'gray', label: 'Серый' },
];
const tags = ref<Tag[]>([]);
const selected = ref<number[]>([]);
const loadAttempt = ref(0);
const loading = ref(false);
const loadError = ref(false);
const busy = ref(false);
const error = ref('');
const draftError = ref('');
const draft = ref<{ id?: number; name: string; color: string }>();
const pendingDelete = ref<Tag>();
const deleteOpen = ref(false);
const changed = computed(
    () =>
        selected.value.length !== props.assigned.length ||
        props.assigned.some(({ id }) => !selected.value.includes(id)),
);

watch([open, loadAttempt], async ([visible], _previous, onCleanup) => {
    if (!visible) return;
    const request = new AbortController();
    onCleanup(() => request.abort());
    tags.value = [];
    selected.value = props.assigned.map(({ id }) => id);
    draft.value = undefined;
    error.value = '';
    loadError.value = false;
    loading.value = true;
    try {
        const result = await props.api.listTags(request.signal);
        if (!request.signal.aborted) tags.value = result.data;
    } catch {
        if (!request.signal.aborted) loadError.value = true;
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
});

function toggle(id: number) {
    error.value = '';
    if (selected.value.includes(id)) {
        selected.value = selected.value.filter((value) => value !== id);
    } else if (selected.value.length < 50) {
        selected.value.push(id);
    } else {
        error.value = 'Можно прикрепить до 50 тегов.';
    }
}

function edit(tag?: Tag) {
    draftError.value = '';
    draft.value = tag ? { ...tag } : { name: '', color: 'violet' };
}

async function saveTag() {
    if (busy.value || !draft.value) return;
    const { id, name, color } = draft.value;
    if (!name.trim()) {
        draftError.value = 'Введи название тега.';
        return;
    }
    busy.value = true;
    draftError.value = '';
    try {
        const json = { name: name.trim(), color };
        const saved =
            id === undefined
                ? await props.api.createTag(json)
                : await props.api.updateTag(id, json);
        tags.value = [...tags.value.filter((tag) => tag.id !== saved.id), saved].sort((a, b) =>
            a.name.localeCompare(b.name, 'ru'),
        );
        if (id === undefined) toggle(saved.id);
        else emit('tagChanged', saved.id, saved);
        draft.value = undefined;
        toast.success(id === undefined ? 'Тег создан' : 'Тег обновлён', saved.name);
    } catch (failure) {
        draftError.value =
            (failure as { status?: number })?.status === 409
                ? 'Тег с таким названием уже существует.'
                : 'Не удалось сохранить тег.';
    } finally {
        busy.value = false;
    }
}

function requestDelete(tag: Tag) {
    pendingDelete.value = tag;
    deleteOpen.value = true;
}

async function deleteTag() {
    const tag = pendingDelete.value;
    if (!tag) return;
    await props.api.deleteTag(tag.id);
    selected.value = selected.value.filter((id) => id !== tag.id);
    tags.value = tags.value.filter(({ id }) => id !== tag.id);
    emit('tagChanged', tag.id);
    toast.success('Тег удалён', tag.name);
}

async function apply() {
    if (busy.value || !changed.value || draft.value) return;
    busy.value = true;
    error.value = '';
    try {
        await props.apply(selected.value);
        open.value = false;
        toast.success('Теги сохранены');
    } catch {
        error.value =
            'Не удалось сохранить выбор тегов. Открой панель заново, если каталог изменился.';
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        :title="title"
        description="Выбери теги из общего каталога."
        side="left"
        :busy="busy"
    >
        <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
        <div class="dialog-form">
            <p v-if="loading" class="muted-text" role="status">Загружаем теги…</p>
            <template v-else-if="loadError">
                <p class="studio-alert" role="alert">Не удалось загрузить теги.</p>
                <BaseButton variant="secondary" @click="loadAttempt++">Повторить</BaseButton>
            </template>
            <template v-else>
                <form
                    v-if="draft"
                    class="metadata-inline dialog-form"
                    novalidate
                    @submit.prevent="saveTag"
                >
                    <h3 class="panel-title">
                        {{ draft.id ? 'Редактирование тега' : 'Новый тег' }}
                    </h3>
                    <TextField
                        v-model="draft.name"
                        label="Название"
                        maxlength="40"
                        placeholder="Например, фантастика"
                        :errors="draftError ? [draftError] : undefined"
                        :disabled="busy"
                        required
                        @update:model-value="draftError = ''"
                    />
                    <FieldShell label="Цвет" v-slot="{ control }">
                        <BaseSelect
                            v-model="draft.color"
                            v-bind="control"
                            :options="colors"
                            :disabled="busy"
                        >
                            <template #leading
                                ><span class="idea-tag metadata-color" :data-color="draft.color"
                            /></template>
                        </BaseSelect>
                    </FieldShell>
                    <div class="metadata-inline-actions">
                        <BaseButton
                            variant="secondary"
                            size="sm"
                            :disabled="busy"
                            @click="draft = undefined"
                            >Отмена</BaseButton
                        >
                        <BaseButton type="submit" size="sm" :loading="busy">{{
                            draft.id ? 'Сохранить тег' : 'Создать тег'
                        }}</BaseButton>
                    </div>
                </form>
                <BaseButton v-else variant="secondary" block @click="edit()">
                    <template #leading><Plus /></template>Новый тег
                </BaseButton>
                <p v-if="!tags.length && !error" class="muted-text">
                    Здесь появятся созданные теги.
                </p>
                <ul v-if="tags.length" class="metadata-list">
                    <li v-for="tag in tags" :key="tag.id" class="metadata-row">
                        <BaseButton
                            class="metadata-choice"
                            variant="navigation"
                            :aria-pressed="selected.includes(tag.id)"
                            :disabled="busy"
                            @click="toggle(tag.id)"
                        >
                            <template #leading>
                                <Check v-if="selected.includes(tag.id)" />
                                <TagIcon v-else />
                            </template>
                            <span class="idea-tag" :data-color="tag.color">{{ tag.name }}</span>
                        </BaseButton>
                        <div class="metadata-row-actions">
                            <BaseButton
                                variant="ghost"
                                size="sm"
                                icon-only
                                :aria-label="'Редактировать тег ' + tag.name"
                                :disabled="Boolean(draft) || busy"
                                @click="edit(tag)"
                                ><template #leading><Pencil /></template
                            ></BaseButton>
                            <BaseButton
                                variant="ghost"
                                size="sm"
                                icon-only
                                :aria-label="'Удалить тег ' + tag.name"
                                :disabled="Boolean(draft) || busy"
                                @click="requestDelete(tag)"
                                ><template #leading><Trash2 /></template
                            ></BaseButton>
                        </div>
                    </li>
                </ul>
            </template>
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </div>
        <ConfirmDialog
            v-model="deleteOpen"
            title="Удалить тег?"
            :description="'Тег «' + pendingDelete?.name + '» исчезнет из всех идей и материалов.'"
            confirm-label="Удалить тег"
            failure-message="Не удалось удалить тег."
            :action="deleteTag"
        />
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false"
                >Закрыть</BaseButton
            >
            <BaseButton
                :loading="busy && !draft"
                :disabled="loading || !changed || Boolean(draft)"
                @click="apply"
                >Сохранить теги</BaseButton
            >
        </template>
    </AppDialog>
</template>
