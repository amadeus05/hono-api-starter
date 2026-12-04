<script setup lang="ts">
import { onMounted, onScopeDispose, ref, shallowRef } from 'vue';
import { Clapperboard, Plus } from '@lucide/vue';
import type { AnimationsApi } from '../../api/animationsApi';
import { toast } from '../../composables/useToast';
import type {
    AnimationStore,
    AnimationVariant,
    AnimationVersion,
} from '../../models/Animation.model';
import type { Script } from '../../models/Script.model';
import BaseButton from '../ui/BaseButton.vue';
import EmptyState from '../ui/EmptyState.vue';
import AnimationCard from './AnimationCard.vue';
import AnimationCreateDialog from './AnimationCreateDialog.vue';
import '../../styles/materials.css';
import '../../styles/animations.css';

const props = defineProps<{
    api: AnimationsApi;
    scripts: readonly Script[];
    currentVariantId?: number;
    demo: boolean;
}>();
const emit = defineEmits<{ signIn: [] }>();
const items = shallowRef<AnimationVariant[]>([]);
const createOpen = ref(false);
const uploading = ref(false);
const loading = ref(false);
const error = ref(false);
let request: AbortController | undefined;

async function load() {
    if (props.demo || loading.value) return;
    const context = new AbortController();
    request = context;
    loading.value = true;
    error.value = false;
    try {
        const result = await props.api.list(context.signal);
        if (!context.signal.aborted) items.value = result.data;
    } catch {
        if (!context.signal.aborted) error.value = true;
    } finally {
        if (!context.signal.aborted) loading.value = false;
    }
}

onMounted(() => {
    void load();
});
onScopeDispose(() => request?.abort());

async function create(data: AnimationStore) {
    const item = await props.api.create(data);
    items.value = [...items.value, item];
    toast.success('Анимация создана', item.label);
}

function addVersion(version: AnimationVersion) {
    items.value = items.value.map((item) =>
        item.id === version.animationId ? { ...item, versions: [version, ...item.versions] } : item,
    );
}

function setCurrent(animationId: number, versionId: number) {
    items.value = items.value.map((item) =>
        item.id === animationId
            ? {
                  ...item,
                  versions: item.versions.map((version) => ({
                      ...version,
                      current: version.id === versionId,
                  })),
              }
            : item,
    );
}

defineExpose({ uploading });
</script>

<template>
    <section class="studio-surface materials-panel" aria-labelledby="animation-title">
        <header class="library-toolbar">
            <div class="library-title">
                <h2 id="animation-title" class="panel-title">HTML-анимации</h2>
                <span
                    v-if="items.length"
                    class="library-count"
                    :aria-label="'Анимаций: ' + items.length"
                    >{{ items.length }}</span
                >
            </div>
            <AnimationCreateDialog
                v-if="!demo"
                v-model="createOpen"
                :create="create"
                :initial-label="items.length ? '' : 'Основная анимация'"
                :scripts="scripts"
                :current-variant-id="currentVariantId"
            >
                <template #trigger>
                    <BaseButton :disabled="loading || error">
                        <template #leading><Plus /></template>Добавить анимацию
                    </BaseButton>
                </template>
            </AnimationCreateDialog>
        </header>
        <EmptyState v-if="demo" title="Войди, чтобы сохранять анимации">
            <template #icon><Clapperboard :size="23" /></template>
            <BaseButton variant="secondary" size="sm" @click="emit('signIn')"
                >Войти в аккаунт</BaseButton
            >
        </EmptyState>
        <p v-else-if="loading" class="muted-text material-loading" role="status">
            Загружаем анимации…
        </p>
        <div v-else-if="error" class="material-load-error">
            <p class="muted-text" role="status">Не удалось загрузить анимации.</p>
            <BaseButton variant="secondary" size="sm" @click="load">Повторить</BaseButton>
        </div>
        <div v-else-if="items.length" class="animation-list">
            <AnimationCard
                v-for="item in items"
                :key="item.id"
                :item="item"
                :scripts="scripts"
                :api="api"
                @uploading="uploading = $event"
                @version-added="addVersion"
                @current-changed="setCurrent"
            />
        </div>
        <EmptyState
            v-else
            title="Анимаций пока нет"
            description="Добавь вариант, чтобы загружать и сравнивать его версии."
        >
            <template #icon><Clapperboard :size="23" /></template>
        </EmptyState>
    </section>
</template>
