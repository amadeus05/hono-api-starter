<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { Check, File, Upload } from '@lucide/vue';
import type { AttachmentsApi } from '../../api/attachmentsApi';
import type { ErrorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import { fileSize } from '../../format/fileSize';
import type { Attachment } from '../../models/Attachment.model';
import type { Script } from '../../models/Script.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import UploadProgressStatus from '../ui/UploadProgressStatus.vue';
import ScriptScopeField from '../ideas/ScriptScopeField.vue';

type UploadRow = {
    id: number;
    file: globalThis.File;
    state: 'ready' | 'sending' | 'processing' | 'done' | 'failed';
    loaded: number;
    error?: ErrorText;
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
        ? props.files.map((file, id) => ({ id, file, state: 'ready', loaded: 0 }))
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
            row.loaded = 0;
            row.error = undefined;
            try {
                const item = await props.upload(
                    row.file,
                    variant.value,
                    (loaded, sent) => {
                        if (context.signal.aborted) return;
                        row.loaded = Math.min(loaded, row.file.size);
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
                row.error = describeError(failure, 'UPLOAD_FAILED');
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
        :error-language="failed"
    >
        <div class="dialog-form">
            <ScriptScopeField v-model="variant" :scripts="scripts" :disabled="busy" />
            <ul class="upload-files">
                <li v-for="row in rows" :key="row.id" class="upload-file">
                    <div class="upload-file-line">
                        <File :size="16" aria-hidden="true" />
                        <strong>{{ row.file.name }}</strong>
                        <small>{{ fileSize(row.file.size) }}</small>
                    </div>
                    <UploadProgressStatus
                        v-if="row.state === 'sending' || row.state === 'processing'"
                        :loaded="row.loaded"
                        :total="row.file.size"
                        :sent="row.state === 'processing'"
                        :label="'Загрузка ' + row.file.name"
                    />
                    <small v-else-if="row.state === 'done'" class="upload-done"
                        ><Check :size="14" aria-hidden="true" />Загружен</small
                    >
                    <small v-else-if="row.error" class="upload-error" role="alert">{{
                        translateError(row.error)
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
