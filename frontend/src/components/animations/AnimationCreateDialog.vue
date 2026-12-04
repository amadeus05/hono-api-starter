<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import type { ErrorText } from '../../api/http';
import { describeError, translateError } from '../../format/apiErrors';
import type { AnimationStore } from '../../models/Animation.model';
import type { Script } from '../../models/Script.model';
import { apiFieldErrors, useFormErrors } from '../../validation/errors';
import ScriptScopeField from '../ideas/ScriptScopeField.vue';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    initialLabel: string;
    currentVariantId?: number;
    scripts: readonly Script[];
    create: (data: AnimationStore) => Promise<void>;
}>();
const formId = useId();
const form = ref<HTMLFormElement>();
const label = ref('');
const variant = ref<number | null>(null);
const saving = ref(false);
const requestError = ref<ErrorText>();
const { issues, errors, clearError } = useFormErrors();
const error = computed(() =>
    requestError.value ? translateError(requestError.value) : errors.value.root?.[0],
);

watch(open, (visible) => {
    if (!visible) return;
    label.value = props.initialLabel;
    variant.value = props.currentVariantId ?? null;
    requestError.value = undefined;
    issues.value = {};
});

async function submit() {
    if (saving.value) return;
    requestError.value = undefined;
    issues.value = {};
    const name = label.value.trim();
    if (!name || name.length > 120) {
        issues.value.label = [
            name ? { code: 'TOO_LONG', params: { max: 120 } } : { code: 'REQUIRED' },
        ];
        await nextTick();
        form.value?.querySelector('input')?.focus();
        return;
    }
    saving.value = true;
    try {
        await props.create({ label: name, variantId: variant.value });
        open.value = false;
    } catch (failure) {
        issues.value = apiFieldErrors(failure);
        if (!issues.value.label && !issues.value.root)
            requestError.value = describeError(failure, 'SAVE_FAILED');
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Новая анимация"
        description="Этот вариант будет хранить свои версии HTML."
        :busy="saving"
        :error-language="Boolean(error || errors.label)"
    >
        <template #trigger><slot name="trigger" /></template>
        <form :id="formId" ref="form" class="dialog-form" novalidate @submit.prevent="submit">
            <TextField
                v-model="label"
                label="Название"
                maxlength="120"
                placeholder="Например, вертикальная версия"
                required
                :errors="errors.label"
                :disabled="saving"
                @update:model-value="clearError('label')"
            />
            <ScriptScopeField v-model="variant" :scripts="scripts" :disabled="saving" />
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </form>
        <template #footer>
            <BaseButton variant="secondary" :disabled="saving" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" :form="formId" :loading="saving">Создать</BaseButton>
        </template>
    </AppDialog>
</template>
