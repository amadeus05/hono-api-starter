<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { Check, File, Upload } from '@lucide/vue';
import {
    attachmentFilenameLimit,
    attachmentFilenamePattern,
} from '../../../../shared/attachmentFilename';
import type { AttachmentsApi } from '../../api/attachmentsApi';
import type { ErrorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import { fileSize } from '../../format/fileSize';
import type { Attachment } from '../../models/Attachment.model';
import type { Script } from '../../models/Script.model';
import { apiFieldErrors } from '../../validation/errors';
import AppDialog from '../ui/AppDialog.vue';
import AppTooltip from '../ui/AppTooltip.vue';
import BaseButton from '../ui/BaseButton.vue';
import UploadProgressStatus from '../ui/UploadProgressStatus.vue';
import ScriptScopeField from '../ideas/ScriptScopeField.vue';

type UploadRow = {
    id: number;
    file: globalThis.File;
    state: 'ready' | 'sending' | 'processing' | 'done' | 'failed' | 'invalid';
    loaded: number;
    errors: ErrorText[];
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
const hasErrors = computed(() => rows.value.some((row) => row.errors.length));
const pending = computed(() =>
    rows.value.filter(({ state }) => state === 'ready' || state === 'failed'),
);
let request: AbortController | undefined;

function filenameError(name: string): ErrorText | undefined {
    const normalized = name.trim();
    if (normalized.length > attachmentFilenameLimit) {
        return { code: 'ATTACHMENT_FILENAME_TOO_LONG', params: { max: attachmentFilenameLimit } };
    }
    if (!attachmentFilenamePattern.test(normalized)) return { code: 'ATTACHMENT_FILENAME_INVALID' };
}

function uploadErrors(failure: unknown): ErrorText[] {
    const fields = apiFieldErrors(failure);
    const issues = Object.entries(fields).flatMap(([field, errors]) =>
        errors.map((issue) => {
            if (field === 'name' && issue.code === 'TOO_LONG') {
                return { ...issue, code: 'ATTACHMENT_FILENAME_TOO_LONG' };
            }
            if (field === 'name' && issue.code === 'INVALID_STRING') {
                return { ...issue, code: 'ATTACHMENT_FILENAME_INVALID' };
            }
            if (field === 'variantId') return { ...issue, code: 'ATTACHMENT_SCOPE_INVALID' };
            return issue;
        }),
    );
    return issues.length ? issues : [describeError(failure, 'UPLOAD_FAILED')];
}

watch(open, (visible) => {
    rows.value = visible
        ? props.files.map((file, id) => {
              const error = filenameError(file.name);
              return {
                  id,
                  file,
                  state: error ? 'invalid' : 'ready',
                  loaded: 0,
                  errors: error ? [error] : [],
              };
          })
        : [];
    if (visible) variant.value = props.currentVariantId ?? null;
});
onScopeDispose(() => request?.abort());

async function start() {
    if (busy.value || !pending.value.length) return;
    const batch = pending.value;
    const context = new AbortController();
    request = context;
    busy.value = true;

    try {
        for (const row of batch) {
            row.state = 'sending';
            row.loaded = 0;
            row.errors = [];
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
                row.errors = uploadErrors(failure);
                row.state = row.errors.some(
                    ({ code }) =>
                        code === 'ATTACHMENT_FILENAME_TOO_LONG' ||
                        code === 'ATTACHMENT_FILENAME_INVALID',
                )
                    ? 'invalid'
                    : 'failed';
            }
        }
        if (!hasErrors.value) {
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
        :error-language="hasErrors"
    >
        <div class="dialog-form">
            <ScriptScopeField v-model="variant" :scripts="scripts" :disabled="busy" />
            <ul class="upload-files">
                <li v-for="row in rows" :key="row.id" class="upload-file">
                    <div class="upload-file-line">
                        <File :size="16" aria-hidden="true" />
                        <AppTooltip :text="row.file.name"
                            ><strong>{{ row.file.name }}</strong></AppTooltip
                        >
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
                    <div v-else-if="row.errors.length" class="upload-error" role="alert">
                        <p v-for="(issue, index) in row.errors" :key="index">
                            {{ translateError(issue, 'INVALID_FIELD') }}
                        </p>
                    </div>
                </li>
            </ul>
        </div>
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false">{{
                hasErrors ? 'Закрыть' : 'Отмена'
            }}</BaseButton>
            <BaseButton :loading="busy" :disabled="!pending.length" @click="start">
                <template #leading><Upload /></template
                >{{ failed ? 'Повторить загрузку' : 'Загрузить' }}
            </BaseButton>
        </template>
    </AppDialog>
</template>
