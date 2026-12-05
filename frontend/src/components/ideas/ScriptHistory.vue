<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { ArrowLeft, Clock3, History, RotateCcw } from '@lucide/vue';
import type { ErrorText } from '../../api/http';
import type { ScriptsApi } from '../../api/scriptsApi';
import { describeError, translateError } from '../../format/apiErrors';
import { versionLabel, type ScriptSnapshot, type ScriptVersion } from '../../models/Script.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import ScriptItemActions from './ScriptItemActions.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    scriptId: number;
    api: ScriptsApi;
    refresh: number;
    restore: (version: ScriptSnapshot) => Promise<void>;
}>();

const versions = ref<ScriptVersion[]>([]);
const preview = shallowRef<ScriptSnapshot>();
const loading = ref(false);
const versionLoading = ref(false);
const restoring = ref(false);
const confirming = ref(false);
const error = ref<ErrorText>();
const formatter = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
});
let listRequest: AbortController | undefined;
let previewRequest: AbortController | undefined;

async function load() {
    listRequest?.abort();
    const request = new AbortController();
    listRequest = request;
    loading.value = true;
    error.value = undefined;
    try {
        const result = await props.api.versions(props.scriptId, request.signal);
        if (!request.signal.aborted) versions.value = result.data;
    } catch (failure) {
        if (!request.signal.aborted) error.value = describeError(failure, 'LOAD_FAILED');
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
}

async function showVersion(id: number) {
    previewRequest?.abort();
    const request = new AbortController();
    previewRequest = request;
    versionLoading.value = true;
    error.value = undefined;
    try {
        const result = await props.api.version(props.scriptId, id, request.signal);
        if (!request.signal.aborted) preview.value = result;
    } catch (failure) {
        if (!request.signal.aborted) error.value = describeError(failure, 'LOAD_FAILED');
    } finally {
        if (!request.signal.aborted) versionLoading.value = false;
    }
}

function clearPreview() {
    previewRequest?.abort();
    preview.value = undefined;
    confirming.value = false;
    versionLoading.value = false;
    error.value = undefined;
}

async function restore() {
    if (!preview.value || restoring.value) return;
    restoring.value = true;
    error.value = undefined;
    try {
        await props.restore(preview.value);
        clearPreview();
    } catch (failure) {
        error.value = describeError(failure, 'SAVE_FAILED');
    } finally {
        restoring.value = false;
    }
}

function dateLabel(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : formatter.format(date);
}

async function renameVersion(id: number, label: string) {
    const updated = await props.api.renameVersion(props.scriptId, id, label);
    versions.value = versions.value.map((version) =>
        version.id === id ? { ...version, label: updated.label } : version,
    );
    if (preview.value?.id === id) preview.value = { ...preview.value, label: updated.label };
}

async function deleteVersion(id: number) {
    await props.api.deleteVersion(props.scriptId, id);
    versions.value = versions.value.filter((version) => version.id !== id);
    if (preview.value?.id === id) clearPreview();
}

watch(
    [open, () => props.refresh],
    ([visible]) => {
        if (visible) void load();
        else {
            listRequest?.abort();
            clearPreview();
        }
    },
    { immediate: true },
);

onScopeDispose(() => {
    listRequest?.abort();
    previewRequest?.abort();
});
</script>

<template>
    <AppDialog
        v-model="open"
        :error-language="Boolean(error)"
        title="История версий"
        description="Сохранённые редакции этого сценария."
        side="right"
        :busy="restoring"
    >
        <template #trigger>
            <BaseButton variant="secondary"
                ><template #leading><History /></template>История</BaseButton
            >
        </template>
        <template v-if="preview">
            <BaseButton
                variant="ghost"
                size="sm"
                class="history-back"
                :disabled="restoring"
                @click="clearPreview"
            >
                <template #leading><ArrowLeft /></template>К версиям
            </BaseButton>
            <article class="version-preview">
                <div class="version-meta">
                    <h3>{{ versionLabel(preview.label) }}</h3>
                    <time :datetime="preview.createdAt">{{ dateLabel(preview.createdAt) }}</time>
                </div>
                <pre>{{ preview.body || 'В этой версии нет текста.' }}</pre>
            </article>
            <p v-if="confirming" class="version-confirm">
                Текущий черновик сохранится в истории перед восстановлением.
            </p>
        </template>
        <template v-else>
            <p v-if="loading || versionLoading" class="muted-text" role="status">
                Загружаем {{ versionLoading ? 'версию' : 'историю' }}…
            </p>
            <p v-else-if="!versions.length && !error" class="muted-text">
                Здесь появятся сохранённые версии сценария.
            </p>
            <ul v-else class="version-list">
                <li v-for="version in versions" :key="version.id" class="script-item-row">
                    <BaseButton
                        variant="ghost"
                        block
                        class="version-row"
                        @click="showVersion(version.id)"
                    >
                        <template #leading><Clock3 /></template>
                        <strong>{{ versionLabel(version.label) }}</strong>
                        <small>{{ dateLabel(version.createdAt) }}</small>
                    </BaseButton>
                    <ScriptItemActions
                        kind="version"
                        :label="versionLabel(version.label)"
                        :rename="(label) => renameVersion(version.id, label)"
                        :remove="() => deleteVersion(version.id)"
                    />
                </li>
            </ul>
        </template>
        <p v-if="error" class="studio-alert history-error" role="alert">
            {{ translateError(error) }}
        </p>
        <template #footer>
            <template v-if="preview">
                <BaseButton
                    v-if="confirming"
                    variant="secondary"
                    :disabled="restoring"
                    @click="confirming = false"
                    >Отмена</BaseButton
                >
                <BaseButton v-if="confirming" :loading="restoring" @click="restore"
                    >Подтвердить восстановление</BaseButton
                >
                <BaseButton v-else variant="secondary" @click="confirming = true">
                    <template #leading><RotateCcw /></template>Восстановить версию
                </BaseButton>
            </template>
            <BaseButton v-else-if="error" variant="secondary" @click="load">Повторить</BaseButton>
        </template>
    </AppDialog>
</template>
