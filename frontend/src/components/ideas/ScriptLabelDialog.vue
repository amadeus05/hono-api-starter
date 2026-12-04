<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import type { ErrorText } from '../../api/http';
import { describeError, translateError } from '../../format/apiErrors';
import { apiFieldErrors, useFormErrors } from '../../validation/errors';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    title: string;
    description: string;
    initialLabel?: string;
    copyAvailable?: boolean;
    placeholder: string;
    submitLabel: string;
    action: (label: string, copy: boolean) => Promise<void>;
}>();
const field = ref<HTMLFormElement>();
const id = useId();
const label = ref('');
const copy = ref(false);
const { issues, errors, clearError } = useFormErrors();
const requestError = ref<ErrorText>();
const error = computed(() =>
    requestError.value ? translateError(requestError.value) : errors.value.root?.[0],
);
const busy = ref(false);

watch(open, (value) => {
    if (!value) return;
    label.value = props.initialLabel ?? '';
    copy.value = false;
    issues.value = {};
    requestError.value = undefined;
});

async function submit() {
    if (busy.value) return;
    requestError.value = undefined;
    issues.value = {};
    const name = label.value.trim();
    if (!name || name.length > 120) {
        issues.value.label = [
            name ? { code: 'TOO_LONG', params: { max: 120 } } : { code: 'REQUIRED' },
        ];
        await nextTick();
        field.value?.querySelector('input')?.focus();
        return;
    }
    busy.value = true;
    try {
        await props.action(name, copy.value);
        open.value = false;
    } catch (failure) {
        issues.value = apiFieldErrors(failure);
        if (!issues.value.label && !issues.value.root)
            requestError.value = describeError(failure, 'SAVE_FAILED');
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        :title="title"
        :description="description"
        :busy="busy"
        :error-language="Boolean(error || errors.label)"
    >
        <form :id="id" ref="field" class="dialog-form" novalidate @submit.prevent="submit">
            <TextField
                v-model="label"
                label="Название"
                :placeholder="placeholder"
                maxlength="120"
                :errors="errors.label"
                :disabled="busy"
                @update:model-value="clearError('label')"
            />
            <label v-if="copyAvailable" class="script-copy">
                <input v-model="copy" type="checkbox" :disabled="busy" />
                Скопировать текст текущего варианта
            </label>
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </form>
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" :form="id" :loading="busy">{{ submitLabel }}</BaseButton>
        </template>
    </AppDialog>
</template>
