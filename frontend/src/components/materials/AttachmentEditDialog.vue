<script setup lang="ts">
import { ref, useId, watch } from 'vue';
import { z } from 'zod';
import { toast } from '../../composables/useToast';
import type { Attachment, AttachmentUpdate } from '../../models/Attachment.model';
import type { Script } from '../../models/Script.model';
import { zodErrors, type FormErrors } from '../../validation/errors';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';
import AttachmentScopeField from './AttachmentScopeField.vue';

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
        .max(180, 'Максимум 180 символов.')
        .regex(/^[^\x00-\x1f\x7f/\\]+$/, 'Убери косые черты и управляющие символы.'),
    note: z.string().trim().max(1000, 'Максимум 1000 символов.'),
    variantId: z.number().nullable(),
});
const formId = useId();
const values = ({ name, note, variantId }: Attachment) => ({ name, note, variantId });
const form = ref(values(props.item));
const saving = ref(false);
const errors = ref<FormErrors>({});
const error = ref('');

watch(open, (visible) => {
    if (!visible) return;
    form.value = values(props.item);
    errors.value = {};
    error.value = '';
});

async function save() {
    if (saving.value) return;
    error.value = '';
    const parsed = schema.safeParse(form.value);
    errors.value = parsed.success ? {} : zodErrors(parsed.error.issues);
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
    } catch {
        error.value = 'Не удалось сохранить материал.';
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
    >
        <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
        <form :id="formId" class="dialog-form" novalidate @submit.prevent="save">
            <TextField
                v-model="form.name"
                label="Название"
                name="name"
                maxlength="180"
                required
                :disabled="saving"
                :errors="errors.name"
                @update:model-value="delete errors.name"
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
                @update:model-value="delete errors.note"
            />
            <AttachmentScopeField v-model="form.variantId" :scripts="scripts" :disabled="saving" />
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
