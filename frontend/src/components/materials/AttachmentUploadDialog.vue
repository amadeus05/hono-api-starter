<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { Check, File, Upload } from '@lucide/vue';
import { attachmentUploadError, type AttachmentsApi } from '../../api/attachmentsApi';
import { toast } from '../../composables/useToast';
import { fileSize, type Attachment } from '../../models/Attachment.model';
import type { Script } from '../../models/Script.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import BaseProgress from '../ui/BaseProgress.vue';
import AttachmentScopeField from './AttachmentScopeField.vue';

type UploadRow = {
    id: number;
    file: globalThis.File;
    state: 'ready' | 'sending' | 'processing' | 'done' | 'failed';
    loaded: number;
    percent: number;
    error?: string;
};
const open = defineModel<boolean>({ required: true });
const busy = defineModel<boolean>('busy', { required: true });
const props = defineProps<{
    files: readonly globalThis.File[];
    scripts: readonly Script[];
    currentVariantId?: number;
    upload: AttachmentsApi['upload'];
}>();
const emit = defineEmits<{ uploaded: [item: Attachment] }>();
const rows = ref<UploadRow[]>([]);
const variant = ref<number | null>(null);
const failed = computed(() => rows.value.some((row) => row.state === 'failed'));
let request: AbortController | undefined;

watch(open, (visible) => {
    rows.value = visible
        ? props.files.map((file, id) => ({ id, file, state: 'ready', loaded: 0, percent: 0 }))
        : [];
    if (visible) variant.value = props.currentVariantId ?? null;
});
onScopeDispose(() => request?.abort());

async function start() {
    if (busy.value || !rows.value.length) return;
    const pending = rows.value.filter((row) => row.state !== 'done');
    const context = new AbortController();
    request = context;
    busy.value = true;

    try {
        for (const row of pending) {
            row.state = 'sending';
            row.loaded = row.percent = 0;
            row.error = undefined;
            try {
                const item = await props.upload(
                    row.file,
                    variant.value,
                    (loaded, sent) => {
                        if (context.signal.aborted) return;
                        row.loaded = Math.min(loaded, row.file.size);
                        row.percent = sent
                            ? 100
                            : Math.min(99, Math.floor((row.loaded / (row.file.size || 1)) * 100));
                        if (sent) row.state = 'processing';
                    },
                    context.signal,
                );
                if (context.signal.aborted) return;
                row.state = 'done';
                emit('uploaded', item);
            } catch (failure) {
                if (context.signal.aborted) return;
                row.state = 'failed';
                row.error = attachmentUploadError(failure);
            }
        }
        if (!failed.value) {
            open.value = false;
            toast.success('Файлы загружены');
        }
    } finally {
        busy.value = false;
        request = undefined;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Добавить материалы"
        description="Файлы прикрепятся к идее или выбранному сценарию."
        :busy="busy"
    >
        <div class="dialog-form">
            <AttachmentScopeField v-model="variant" :scripts="scripts" :disabled="busy" />
            <ul class="upload-files">
                <li v-for="row in rows" :key="row.id" class="upload-file">
                    <div class="upload-file-line">
                        <File :size="16" aria-hidden="true" />
                        <strong>{{ row.file.name }}</strong>
                        <small>{{ fileSize(row.file.size) }}</small>
                    </div>
                    <template v-if="row.state === 'sending' || row.state === 'processing'">
                        <div class="upload-file-line upload-file-status">
                            <span role="status">{{
                                row.state === 'processing' ? 'Сохраняем файл…' : 'Загружаем файл…'
                            }}</span>
                            <span aria-hidden="true">{{ row.percent }}%</span>
                        </div>
                        <BaseProgress
                            :value="row.percent"
                            :aria-label="'Загрузка ' + row.file.name"
                        />
                        <small class="muted-text"
                            >{{ fileSize(row.loaded) }} из {{ fileSize(row.file.size) }}</small
                        >
                    </template>
                    <small v-else-if="row.state === 'done'" class="upload-done"
                        ><Check :size="14" aria-hidden="true" />Загружен</small
                    >
                    <small v-else-if="row.error" class="upload-error" role="alert">{{
                        row.error
                    }}</small>
                </li>
            </ul>
        </div>
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false">{{
                failed ? 'Закрыть' : 'Отмена'
            }}</BaseButton>
            <BaseButton :loading="busy" :disabled="!rows.length" @click="start">
                <template #leading><Upload /></template
                >{{ failed ? 'Повторить загрузку' : 'Загрузить' }}
            </BaseButton>
        </template>
    </AppDialog>
</template>
