<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
    Download,
    Film,
    Headphones,
    Image,
    Layers,
    Lightbulb,
    Maximize,
    Pencil,
    Play,
    Tag as TagIcon,
    Trash2,
} from '@lucide/vue';
import type { AttachmentsApi } from '../../api/attachmentsApi';
import type { MetadataApi } from '../../api/metadataApi';
import { toast } from '../../composables/useToast';
import {
    attachmentFormat,
    type Attachment,
    type AttachmentUpdate,
} from '../../models/Attachment.model';
import { fileSize } from '../../format/fileSize';
import type { FieldChanges, Tag } from '../../models/Idea.model';
import type { Script } from '../../models/Script.model';
import FieldsDrawer from '../metadata/FieldsDrawer.vue';
import TagsDrawer from '../metadata/TagsDrawer.vue';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import AppTooltip from '../ui/AppTooltip.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import AttachmentEditDialog from './AttachmentEditDialog.vue';

const props = defineProps<{
    item: Attachment;
    scripts: readonly Script[];
    api: AttachmentsApi;
    metadata: MetadataApi;
    active: boolean;
    refresh: () => Promise<boolean>;
}>();
const emit = defineEmits<{
    updated: [item: Attachment];
    deleted: [id: number];
    tagChanged: [id: number, tag?: Tag];
    fieldsDeleted: [ids: number[]];
}>();

const previewOpen = ref(false);
const editOpen = ref(false);
const tagsOpen = ref(false);
const fieldsOpen = ref(false);
const deleteOpen = ref(false);
const audio = ref<HTMLAudioElement>();
const mediaError = ref(false);
const refreshing = ref(false);
const kind = computed(() => props.item.mimeType.split('/')[0]);
const scope = computed(
    () => props.scripts.find(({ id }) => id === props.item.variantId)?.label || 'Вся идея',
);
const fieldCount = computed(() => Object.keys(props.item.fields).length);

watch(
    () => props.active,
    (active) => {
        if (active) return;
        audio.value?.pause();
        previewOpen.value = false;
        editOpen.value = false;
        tagsOpen.value = false;
        fieldsOpen.value = false;
        deleteOpen.value = false;
    },
);
watch(
    () => props.item.url,
    () => {
        mediaError.value = false;
    },
);

function update(changes: AttachmentUpdate) {
    return props.api.update(props.item.id, changes);
}

async function remove() {
    await props.api.delete(props.item.id);
    emit('deleted', props.item.id);
    toast.success('Файл удалён');
}

async function applyTags(ids: number[]) {
    emit('updated', await props.api.setTags(props.item.id, ids));
}

async function applyFields(changes: FieldChanges) {
    const item = await props.api.setFields(props.item.id, changes);
    emit('updated', item);
    if (changes.deletedFieldIds.length) emit('fieldsDeleted', changes.deletedFieldIds);
}

async function refreshFile() {
    refreshing.value = true;
    try {
        if (await props.refresh()) mediaError.value = false;
    } finally {
        refreshing.value = false;
    }
}
</script>

<template>
    <article class="material-card">
        <header class="material-card-head">
            <span class="idea-glyph material-symbol" aria-hidden="true">
                <Image v-if="kind === 'image'" :size="19" />
                <Headphones v-else-if="kind === 'audio'" :size="21" />
                <Film v-else :size="21" />
            </span>
            <div class="material-copy">
                <AppTooltip :text="item.name"
                    ><h3>{{ item.name }}</h3></AppTooltip
                >
                <div class="material-meta">
                    <span>{{ attachmentFormat(item.mimeType) }}</span>
                    <span>{{ fileSize(item.size) }}</span>
                </div>
            </div>
            <div class="material-actions">
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    :href="item.downloadUrl"
                    :download="item.name"
                    referrerpolicy="no-referrer"
                    aria-label="Скачать"
                    title="Скачать"
                >
                    <template #leading><Download /></template>
                </BaseButton>
                <AttachmentEditDialog
                    v-model="editOpen"
                    :item="item"
                    :scripts="scripts"
                    :update="update"
                    @updated="emit('updated', $event)"
                >
                    <template #trigger>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            aria-label="Изменить материал"
                            title="Изменить"
                        >
                            <template #leading><Pencil /></template>
                        </BaseButton>
                    </template>
                </AttachmentEditDialog>
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    aria-label="Удалить файл"
                    title="Удалить"
                    @click="deleteOpen = true"
                >
                    <template #leading><Trash2 /></template>
                </BaseButton>
            </div>
        </header>
        <div class="material-stage">
            <template v-if="kind === 'image' && !mediaError">
                <img
                    class="material-stage-image"
                    :src="item.url"
                    alt=""
                    loading="lazy"
                    @error="mediaError = true"
                />
                <BaseButton
                    class="material-open"
                    variant="secondary"
                    size="sm"
                    @click="previewOpen = true"
                >
                    <template #leading><Maximize /></template>Открыть
                </BaseButton>
            </template>
            <button
                v-else-if="kind === 'video'"
                class="material-video-trigger"
                type="button"
                @click="previewOpen = true"
            >
                <span class="material-play"><Play :size="20" aria-hidden="true" /></span>
                Смотреть видео
            </button>
            <div v-else-if="kind === 'audio' && !mediaError" class="material-audio-stage">
                <Headphones :size="23" aria-hidden="true" />
                <audio
                    ref="audio"
                    class="material-audio"
                    :src="item.url"
                    controls
                    preload="none"
                    :aria-label="'Озвучка ' + item.name"
                    @error="mediaError = true"
                />
            </div>
            <div v-else class="material-media-error">
                <span class="muted-text" role="status">Не удалось открыть файл.</span>
                <BaseButton variant="secondary" size="sm" :loading="refreshing" @click="refreshFile"
                    >Обновить ссылку</BaseButton
                >
            </div>
        </div>
        <p v-if="item.note" class="material-note">{{ item.note }}</p>
        <footer class="material-metadata">
            <div class="material-scope">
                <Lightbulb :size="14" aria-hidden="true" />
                <AppTooltip :text="scope"
                    ><span>{{ scope }}</span></AppTooltip
                >
            </div>
            <div v-if="item.tags.length" class="idea-tags" aria-label="Теги материала">
                <span
                    v-for="tag in item.tags"
                    :key="tag.id"
                    class="idea-tag"
                    :data-color="tag.color"
                    >{{ tag.name }}</span
                >
            </div>
            <div class="material-actions">
                <TagsDrawer
                    v-model="tagsOpen"
                    title="Теги материала"
                    :assigned="item.tags"
                    :api="metadata"
                    :apply="applyTags"
                    @tag-changed="(id, tag) => emit('tagChanged', id, tag)"
                >
                    <template #trigger>
                        <BaseButton variant="secondary" size="sm"
                            ><template #leading><TagIcon /></template>Теги</BaseButton
                        >
                    </template>
                </TagsDrawer>
                <FieldsDrawer
                    v-model="fieldsOpen"
                    title="Поля материала"
                    :values="item.fields"
                    :list="metadata.listFields"
                    :apply="applyFields"
                >
                    <template #trigger>
                        <BaseButton variant="secondary" size="sm">
                            <template #leading><Layers /></template>Поля<span v-if="fieldCount">
                                · {{ fieldCount }}</span
                            >
                        </BaseButton>
                    </template>
                </FieldsDrawer>
            </div>
        </footer>
        <AppDialog
            v-if="kind === 'image' || kind === 'video'"
            v-model="previewOpen"
            :title="item.name"
            :description="kind === 'image' ? 'Изображение' : 'Видео'"
            size="wide"
        >
            <div class="material-preview">
                <template v-if="!mediaError">
                    <img
                        v-if="kind === 'image'"
                        :src="item.url"
                        :alt="item.name"
                        @error="mediaError = true"
                    />
                    <video
                        v-else
                        :src="item.url"
                        controls
                        playsinline
                        preload="metadata"
                        :aria-label="item.name"
                        @error="mediaError = true"
                    />
                </template>
                <div v-else class="material-media-error">
                    <p class="muted-text" role="status">Не удалось открыть файл.</p>
                    <BaseButton variant="secondary" :loading="refreshing" @click="refreshFile"
                        >Обновить ссылку</BaseButton
                    >
                </div>
            </div>
        </AppDialog>
        <ConfirmDialog
            v-model="deleteOpen"
            title="Удалить файл?"
            :description="'Файл «' + item.name + '» будет удалён из материалов идеи.'"
            confirm-label="Удалить файл"
            failure-message="Не удалось удалить файл."
            :action="remove"
        />
    </article>
</template>
