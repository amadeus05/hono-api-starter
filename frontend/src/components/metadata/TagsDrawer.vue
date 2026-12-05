<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Check, Pencil, Plus, Tag as TagIcon, Trash2 } from '@lucide/vue';
import type { ErrorText } from '../../api/http';
import type { MetadataApi } from '../../api/metadataApi';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import type { Tag, TagDraft } from '../../models/Idea.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import TagFields from './TagFields.vue';
import '../../styles/metadata.css';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    title: string;
    assigned: Tag[];
    api: MetadataApi;
    apply: (ids: number[]) => Promise<void>;
}>();
const emit = defineEmits<{ tagChanged: [id: number, updated?: Tag] }>();
const tags = ref<Tag[]>([]);
const selected = ref<number[]>([]);
const loadAttempt = ref(0);
const loading = ref(false);
const loadError = ref<ErrorText>();
const busy = ref(false);
const error = ref<ErrorText>();
const draftError = ref<ErrorText>();
const draft = ref<TagDraft>();
const editingId = ref<number>();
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
    error.value = undefined;
    loadError.value = undefined;
    loading.value = true;
    try {
        const result = await props.api.listTags(request.signal);
        if (!request.signal.aborted) tags.value = result.data;
    } catch (failure) {
        if (!request.signal.aborted) loadError.value = describeError(failure, 'LOAD_FAILED');
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
});

function toggle(id: number) {
    error.value = undefined;
    if (selected.value.includes(id)) {
        selected.value = selected.value.filter((value) => value !== id);
    } else if (selected.value.length < 50) {
        selected.value.push(id);
    } else {
        error.value = { code: 'TAG_LIMIT' };
    }
}

function edit(tag?: Tag) {
    draftError.value = undefined;
    editingId.value = tag?.id;
    draft.value = { name: tag?.name ?? '', color: tag?.color ?? 'violet' };
}

async function saveTag() {
    if (busy.value || !draft.value) return;
    const id = editingId.value;
    const { name, color } = draft.value;
    if (!name.trim()) {
        draftError.value = { code: 'REQUIRED' };
        return;
    }
    busy.value = true;
    draftError.value = undefined;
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
        draftError.value = describeError(failure, 'SAVE_FAILED');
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
    error.value = undefined;
    try {
        await props.apply(selected.value);
        open.value = false;
        toast.success('Теги сохранены');
    } catch (failure) {
        error.value = describeError(failure, 'SAVE_FAILED');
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
        :error-language="Boolean(error || draftError || loadError)"
    >
        <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
        <div class="dialog-form">
            <p v-if="loading" class="muted-text" role="status">Загружаем теги…</p>
            <template v-else-if="loadError">
                <p class="studio-alert" role="alert">{{ translateError(loadError) }}</p>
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
                        {{ editingId ? 'Редактирование тега' : 'Новый тег' }}
                    </h3>
                    <TagFields
                        v-model="draft"
                        :error="draftError ? translateError(draftError) : ''"
                        :disabled="busy"
                        @change="draftError = undefined"
                    />
                    <div class="metadata-inline-actions">
                        <BaseButton
                            variant="secondary"
                            size="sm"
                            :disabled="busy"
                            @click="draft = undefined"
                            >Отмена</BaseButton
                        >
                        <BaseButton type="submit" size="sm" :loading="busy">{{
                            editingId ? 'Сохранить тег' : 'Создать тег'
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
                    <li v-for="tag in tags" :key="tag.id" class="metadata-row metadata-tag-row">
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
            <p v-if="error" class="studio-alert" role="alert">{{ translateError(error) }}</p>
        </div>
        <ConfirmDialog
            v-model="deleteOpen"
            title="Удалить тег?"
            :description="
                'Тег «' + pendingDelete?.name + '» исчезнет из всех идей, сценариев и материалов.'
            "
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
