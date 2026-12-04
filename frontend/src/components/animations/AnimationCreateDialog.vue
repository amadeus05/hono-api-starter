<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
import type { AnimationStore } from '../../models/Animation.model';
import type { Script } from '../../models/Script.model';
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
const error = ref('');
const labelErrors = ref<string[]>([]);

watch(open, (visible) => {
    if (!visible) return;
    label.value = props.initialLabel;
    variant.value = props.currentVariantId ?? null;
    error.value = '';
    labelErrors.value = [];
});

async function submit() {
    if (saving.value) return;
    const name = label.value.trim();
    if (!name || name.length > 120) {
        labelErrors.value = [name ? 'Максимум 120 символов.' : 'Введи название.'];
        await nextTick();
        form.value?.querySelector('input')?.focus();
        return;
    }
    saving.value = true;
    error.value = '';
    try {
        await props.create({ label: name, variantId: variant.value });
        open.value = false;
    } catch {
        error.value = 'Не удалось создать анимацию. Попробуй ещё раз.';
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
    >
        <template #trigger><slot name="trigger" /></template>
        <form :id="formId" ref="form" class="dialog-form" novalidate @submit.prevent="submit">
            <TextField
                v-model="label"
                label="Название"
                maxlength="120"
                placeholder="Например, вертикальная версия"
                required
                :errors="labelErrors"
                :disabled="saving"
                @update:model-value="labelErrors = []"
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
