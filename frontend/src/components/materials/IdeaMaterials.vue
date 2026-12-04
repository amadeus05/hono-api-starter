<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { Plus, Upload } from '@lucide/vue';
import type { AttachmentsApi } from '../../api/attachmentsApi';
import type { MetadataApi } from '../../api/metadataApi';
import {
    attachmentFormatLabel,
    attachmentTypes,
    type Attachment,
} from '../../models/Attachment.model';
import { removeFieldValues, replaceAssignedTag, type Tag } from '../../models/Idea.model';
import type { Script } from '../../models/Script.model';
import BaseButton from '../ui/BaseButton.vue';
import AttachmentCard from './AttachmentCard.vue';
import AttachmentUploadDialog from './AttachmentUploadDialog.vue';
import '../../styles/materials.css';

const props = defineProps<{
    api: AttachmentsApi;
    metadata: MetadataApi;
    scripts: readonly Script[];
    currentVariantId?: number;
    active: boolean;
}>();
const emit = defineEmits<{
    tagChanged: [id: number, tag?: Tag];
    fieldsDeleted: [ids: number[]];
}>();

const items = shallowRef<Attachment[]>([]);
const input = ref<HTMLInputElement>();
const uploadFiles = shallowRef<File[]>([]);
const uploadOpen = ref(false);
const uploading = ref(false);
const loading = ref(true);
const failed = ref(false);
const dragging = ref(false);
let request: AbortController | undefined;
let revision = 0;

async function load() {
    request?.abort();
    const context = new AbortController();
    const startedAt = revision;
    request = context;
    loading.value = true;
    failed.value = false;
    try {
        const result = await props.api.list(context.signal);
        if (context.signal.aborted) return false;
        if (startedAt !== revision) return load();
        items.value = result.data;
        return true;
    } catch {
        if (!context.signal.aborted) failed.value = true;
        return false;
    } finally {
        if (!context.signal.aborted) loading.value = false;
    }
}

watch(
    () => props.active,
    (active) => {
        if (active) void load();
        else {
            request?.abort();
            uploadOpen.value = false;
            dragging.value = false;
        }
    },
    { immediate: true },
);

function beforeUnload(event: BeforeUnloadEvent) {
    event.preventDefault();
    event.returnValue = '';
}

watch(uploading, (busy) => {
    if (busy) window.addEventListener('beforeunload', beforeUnload);
    else window.removeEventListener('beforeunload', beforeUnload);
});
watch(uploadOpen, (visible) => {
    if (!visible) uploadFiles.value = [];
});
onScopeDispose(() => {
    request?.abort();
    window.removeEventListener('beforeunload', beforeUnload);
});

function pickFiles() {
    input.value?.click();
}

function queue(files: FileList | null | undefined) {
    if (!files?.length) return;
    uploadFiles.value = Array.from(files);
    uploadOpen.value = true;
}

function pickChange() {
    if (!input.value) return;
    queue(input.value.files);
    input.value.value = '';
}

function drag(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    dragging.value = true;
}

function dragLeave(event: DragEvent) {
    const target = event.currentTarget as HTMLElement;
    if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return;
    dragging.value = false;
}

function drop(event: DragEvent) {
    event.preventDefault();
    dragging.value = false;
    queue(event.dataTransfer?.files);
}

function updated(item: Attachment) {
    revision++;
    items.value = items.value.map((old) =>
        old.id === item.id ? { ...item, url: old.url, downloadUrl: old.downloadUrl } : old,
    );
}

function uploaded(item: Attachment) {
    revision++;
    items.value = [item, ...items.value.filter(({ id }) => id !== item.id)];
}

function deleted(id: number) {
    revision++;
    items.value = items.value.filter((item) => item.id !== id);
}

function updateTag(id: number, tag?: Tag) {
    revision++;
    items.value = items.value.map((item) => ({
        ...item,
        tags: replaceAssignedTag(item.tags, id, tag),
    }));
}

function removeFields(ids: number[]) {
    revision++;
    items.value = items.value.map((item) => ({
        ...item,
        fields: removeFieldValues(item.fields, ids),
    }));
}

function tagChanged(id: number, tag?: Tag) {
    updateTag(id, tag);
    emit('tagChanged', id, tag);
}

function fieldsDeleted(ids: number[]) {
    removeFields(ids);
    emit('fieldsDeleted', ids);
}

defineExpose({ uploading, updateTag, removeFields });
</script>

<template>
    <section class="studio-surface materials-panel" aria-labelledby="materials-title">
        <header class="library-toolbar materials-heading">
            <div class="library-title">
                <h2 id="materials-title" class="panel-title">Материалы</h2>
                <span
                    v-if="items.length"
                    class="library-count"
                    :aria-label="'Файлов: ' + items.length"
                    >{{ items.length }}</span
                >
            </div>
            <div class="material-actions material-toolbar">
                <BaseButton @click="pickFiles"
                    ><template #leading><Plus /></template>Добавить файлы</BaseButton
                >
                <slot name="animations" />
            </div>
        </header>
        <input
            ref="input"
            type="file"
            :accept="attachmentTypes"
            multiple
            hidden
            aria-label="Выбрать файлы"
            @change="pickChange"
        />
        <div
            class="material-drop-region"
            :class="{ 'is-dragging': dragging }"
            @dragenter="drag"
            @dragover="drag"
            @dragleave="dragLeave"
            @drop="drop"
        >
            <BaseButton variant="dashed" block class="material-drop" @click="pickFiles">
                <template #leading><Upload /></template>Перетащи файлы сюда
                <span class="material-drop-note">{{ attachmentFormatLabel }}</span>
            </BaseButton>
        </div>
        <div v-if="failed" class="material-load-error">
            <p class="muted-text" role="status">Не удалось обновить материалы.</p>
            <BaseButton variant="secondary" size="sm" @click="load">Повторить</BaseButton>
        </div>
        <p v-else-if="loading && !items.length" class="muted-text material-loading" role="status">
            Загружаем материалы…
        </p>
        <div v-if="items.length" class="material-list">
            <AttachmentCard
                v-for="item in items"
                :key="item.id"
                :item="item"
                :scripts="scripts"
                :api="api"
                :metadata="metadata"
                :active="active"
                :refresh="load"
                @updated="updated"
                @deleted="deleted"
                @tag-changed="tagChanged"
                @fields-deleted="fieldsDeleted"
            />
        </div>
        <AttachmentUploadDialog
            v-model="uploadOpen"
            v-model:busy="uploading"
            :files="uploadFiles"
            :scripts="scripts"
            :current-variant-id="currentVariantId"
            :upload="api.upload"
            @uploaded="uploaded"
        />
    </section>
</template>
