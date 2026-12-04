<script setup lang="ts">
import { computed, ref } from 'vue';
import { Clapperboard, History, Upload } from '@lucide/vue';
import type { AnimationsApi } from '../../api/animationsApi';
import type { UploadProgress } from '../../api/http';
import { toast } from '../../composables/useToast';
import { describeError } from '../../format/apiErrors';
import type { AnimationVariant, AnimationVersion } from '../../models/Animation.model';
import type { Script } from '../../models/Script.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import AnimationUploadDialog from './AnimationUploadDialog.vue';
import AnimationVersionRow from './AnimationVersionRow.vue';

const props = defineProps<{
    item: AnimationVariant;
    scripts: readonly Script[];
    api: AnimationsApi;
}>();
const emit = defineEmits<{
    uploading: [busy: boolean];
    versionAdded: [version: AnimationVersion];
    currentChanged: [animationId: number, versionId: number];
}>();
const uploadOpen = ref(false);
const historyOpen = ref(false);
const uploading = ref(false);
const pendingId = ref<number>();
const featured = computed(
    () => props.item.versions.find((version) => version.current) ?? props.item.versions[0],
);
const scope = computed(
    () => props.scripts.find(({ id }) => id === props.item.variantId)?.label || 'Вся идея',
);

function changeBusy(value: boolean) {
    uploading.value = value;
    emit('uploading', value);
}

async function upload(file: File, note: string, progress: UploadProgress, signal: AbortSignal) {
    const saved = await props.api.upload(props.item.id, file, note, progress, signal);
    if (!signal.aborted) emit('versionAdded', saved);
}

async function select(id: number) {
    if (pendingId.value !== undefined) return;
    const version = props.item.versions.find((item) => item.id === id);
    if (!version || version.current) return;

    pendingId.value = id;
    try {
        await props.api.setCurrent(props.item.id, id);
        emit('currentChanged', props.item.id, id);
        toast.success('Текущая версия обновлена', 'v' + version.number);
    } catch (failure) {
        toast.error(describeError(failure, 'SAVE_FAILED'));
    } finally {
        pendingId.value = undefined;
    }
}
</script>

<template>
    <article class="animation-card">
        <header class="animation-card-head">
            <span class="idea-glyph material-symbol" aria-hidden="true"
                ><Clapperboard :size="21"
            /></span>
            <div class="animation-card-name">
                <h3>{{ item.label }}</h3>
                <small>{{ scope }}</small>
            </div>
            <div class="animation-card-actions">
                <AnimationUploadDialog
                    v-model="uploadOpen"
                    :busy="uploading"
                    :label="item.label"
                    :upload="upload"
                    @update:busy="changeBusy"
                >
                    <template #trigger>
                        <BaseButton
                            variant="secondary"
                            size="sm"
                            :disabled="pendingId !== undefined"
                        >
                            <template #leading><Upload /></template>Загрузить версию
                        </BaseButton>
                    </template>
                </AnimationUploadDialog>
                <AppDialog
                    v-if="item.versions.length"
                    v-model="historyOpen"
                    title="История версий"
                    :description="item.label"
                    side="right"
                >
                    <template #trigger>
                        <BaseButton variant="ghost" size="sm">
                            <template #leading><History /></template>История ·
                            {{ item.versions.length }}
                        </BaseButton>
                    </template>
                    <ol class="animation-history">
                        <li v-for="version in item.versions" :key="version.id">
                            <AnimationVersionRow
                                :version="version"
                                :animation-label="item.label"
                                :pending-id="pendingId"
                                @select="select"
                            />
                        </li>
                    </ol>
                </AppDialog>
            </div>
        </header>
        <AnimationVersionRow
            v-if="featured"
            :key="featured.id"
            :version="featured"
            :animation-label="item.label"
            featured
            :pending-id="pendingId"
            @select="select"
        />
        <p v-else class="muted-text animation-card-empty">Версий пока нет.</p>
    </article>
</template>
