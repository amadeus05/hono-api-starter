<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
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
const errors = ref<string[]>([]);
const error = ref('');
const busy = ref(false);

watch(open, (value) => {
    if (!value) return;
    label.value = props.initialLabel ?? '';
    copy.value = false;
    errors.value = [];
    error.value = '';
});

async function submit() {
    if (busy.value) return;
    const name = label.value.trim();
    if (!name || name.length > 120) {
        errors.value = [name ? 'Максимум 120 символов.' : 'Введи название.'];
        await nextTick();
        field.value?.querySelector('input')?.focus();
        return;
    }
    busy.value = true;
    error.value = '';
    try {
        await props.action(name, copy.value);
        open.value = false;
    } catch (failure) {
        error.value =
            failure instanceof Error ? failure.message : 'Не удалось сохранить. Попробуй ещё раз.';
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog v-model="open" :title="title" :description="description" :busy="busy">
        <form :id="id" ref="field" class="dialog-form" novalidate @submit.prevent="submit">
            <TextField
                v-model="label"
                label="Название"
                :placeholder="placeholder"
                maxlength="120"
                :errors="errors"
                :disabled="busy"
                @update:model-value="errors = []"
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
