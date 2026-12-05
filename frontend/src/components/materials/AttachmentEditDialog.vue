<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { z } from 'zod';
import {
    attachmentFilenameLimit,
    attachmentFilenamePattern,
} from '../../../../shared/attachmentFilename';
import type { ErrorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import type { Attachment, AttachmentUpdate } from '../../models/Attachment.model';
import type { Script } from '../../models/Script.model';
import { apiFieldErrors, useFormErrors, zodErrors } from '../../validation/errors';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';
import ScriptScopeField from '../ideas/ScriptScopeField.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    item: Attachment;
    scripts: readonly Script[];
    update: (changes: AttachmentUpdate) => Promise<Attachment>;
}>();
const emit = defineEmits<{ updated: [item: Attachment] }>();
const schema = z.object({
    name: z
        .string()
        .trim()
        .min(1, 'Введи название файла.')
        .max(attachmentFilenameLimit)
        .regex(attachmentFilenamePattern, 'Убери косые черты и управляющие символы.'),
    note: z.string().trim().max(1000, 'Максимум 1000 символов.'),
    variantId: z.number().nullable(),
});
const formId = useId();
const values = ({ name, note, variantId }: Attachment) => ({ name, note, variantId });
const form = ref(values(props.item));
const saving = ref(false);
const { issues, errors, clearError } = useFormErrors();
const requestError = ref<ErrorText>();
const error = computed(() =>
    requestError.value ? translateError(requestError.value) : errors.value.root?.[0],
);

watch(open, (visible) => {
    if (!visible) return;
    form.value = values(props.item);
    issues.value = {};
    requestError.value = undefined;
});

async function save() {
    if (saving.value) return;
    requestError.value = undefined;
    const parsed = schema.safeParse(form.value);
    issues.value = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!parsed.success) return;
    const { name, note, variantId } = parsed.data;
    const changed: AttachmentUpdate = {};
    if (name !== props.item.name) changed.name = name;
    if (note !== props.item.note) changed.note = note;
    if (variantId !== props.item.variantId) changed.variantId = variantId;
    if (!Object.keys(changed).length) {
        open.value = false;
        return;
    }

    saving.value = true;
    try {
        const saved = await props.update(changed);
        emit('updated', saved);
        open.value = false;
        toast.success('Материал обновлён');
    } catch (failure) {
        issues.value = apiFieldErrors(failure);
        if (
            !Object.keys(issues.value).some(
                (field) => field === 'name' || field === 'note' || field === 'root',
            )
        ) {
            requestError.value = describeError(failure, 'SAVE_FAILED');
        }
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Изменить материал"
        description="Название, заметка и привязка файла."
        :busy="saving"
        :error-language="Boolean(error || Object.keys(errors).length)"
    >
        <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
        <form :id="formId" class="dialog-form" novalidate @submit.prevent="save">
            <TextField
                v-model="form.name"
                label="Название"
                name="name"
                :maxlength="attachmentFilenameLimit"
                required
                :disabled="saving"
                :errors="errors.name"
                @update:model-value="clearError('name')"
            />
            <TextField
                v-model="form.note"
                label="Заметка"
                name="note"
                multiline
                rows="3"
                maxlength="1000"
                :disabled="saving"
                :errors="errors.note"
                @update:model-value="clearError('note')"
            />
            <ScriptScopeField v-model="form.variantId" :scripts="scripts" :disabled="saving" />
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </form>
        <template #footer>
            <BaseButton variant="secondary" :disabled="saving" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" :form="formId" :loading="saving">Сохранить</BaseButton>
        </template>
    </AppDialog>
</template>
