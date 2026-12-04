<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, useId, watch } from 'vue';
import { Upload } from '@lucide/vue';
import { animationUploadError } from '../../api/animationsApi';
import type { UploadProgress } from '../../api/http';
import { toast } from '../../composables/useToast';
import { animationFileAccept, animationFileLimit } from '../../models/Animation.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import FilePicker from '../ui/FilePicker.vue';
import TextField from '../ui/TextField.vue';
import UploadProgressStatus from '../ui/UploadProgressStatus.vue';

const open = defineModel<boolean>({ required: true });
const busy = defineModel<boolean>('busy', { required: true });
const props = defineProps<{
    label: string;
    upload: (
        file: File,
        note: string,
        onProgress: UploadProgress,
        signal: AbortSignal,
    ) => Promise<void>;
}>();
const formId = useId();
const file = shallowRef<File>();
const note = ref('');
const loaded = ref(0);
const sent = ref(false);
const error = ref('');
const fileErrors = ref<string[]>([]);
let transfer: AbortController | undefined;

watch(open, () => {
    file.value = undefined;
    note.value = '';
    error.value = '';
    fileErrors.value = [];
});

onScopeDispose(() => transfer?.abort());

async function submit() {
    if (busy.value) return;
    const selected = file.value;
    error.value = '';
    fileErrors.value = [];
    if (!selected?.size) {
        fileErrors.value = ['Выбери HTML-файл.'];
        return;
    }
    if (
        selected.name.trim().length > 180 ||
        !/^[^\x00-\x1f\x7f/\\]+\.html?$/i.test(selected.name.trim())
    ) {
        fileErrors.value = ['Выбери файл .html или .htm с названием до 180 символов.'];
        return;
    }
    if (selected.size > animationFileLimit) {
        fileErrors.value = ['HTML-файл должен быть не больше 20 МБ.'];
        return;
    }

    const request = new AbortController();
    transfer = request;
    busy.value = true;
    loaded.value = 0;
    sent.value = false;
    try {
        await props.upload(
            selected,
            note.value.trim(),
            (bytes, complete) => {
                if (request.signal.aborted) return;
                loaded.value = Math.min(bytes, selected.size);
                sent.value = complete;
            },
            request.signal,
        );
        if (request.signal.aborted) return;
        open.value = false;
        toast.success('Версия добавлена');
    } catch (failure) {
        if (!request.signal.aborted) error.value = animationUploadError(failure);
    } finally {
        busy.value = false;
        transfer = undefined;
    }
}
</script>

<template>
    <AppDialog v-model="open" title="Загрузить версию" :description="label" :busy="busy">
        <template #trigger><slot name="trigger" /></template>
        <form :id="formId" class="dialog-form" novalidate @submit.prevent="submit">
            <FilePicker
                v-model="file"
                label="HTML-файл"
                button-label="Выбрать HTML"
                :accept="animationFileAccept"
                hint="Самодостаточный .html или .htm до 20 МБ."
                :disabled="busy"
                :errors="fileErrors"
                @update:model-value="
                    fileErrors = [];
                    error = '';
                "
            />
            <TextField
                v-model="note"
                label="Что изменилось"
                multiline
                rows="3"
                maxlength="1000"
                :disabled="busy"
            />
            <UploadProgressStatus
                v-if="busy && file"
                :loaded="loaded"
                :total="file.size"
                :sent="sent"
                label="Загрузка HTML"
                saving-label="Сохраняем версию…"
            />
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </form>
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" :form="formId" :loading="busy">
                <template #leading><Upload /></template>Загрузить
            </BaseButton>
        </template>
    </AppDialog>
</template>
