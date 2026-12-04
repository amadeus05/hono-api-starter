<script setup lang="ts">
import { fieldKinds } from '../../models/Idea.model';
import { kindLabels, type FieldDraft } from './fieldDraft';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const draft = defineModel<FieldDraft>({ required: true });
defineProps<{
    disabled: boolean;
    renameOnly?: boolean;
    errors?: Partial<Record<keyof FieldDraft, string>>;
}>();
const emit = defineEmits<{ change: [keyof FieldDraft] }>();
const kinds = fieldKinds.map((value) => ({ value, label: kindLabels[value] }));

function update(key: 'name' | 'choices', value: string) {
    draft.value = { ...draft.value, [key]: value };
    emit('change', key);
}

function changeKind(kind: string) {
    const supported = fieldKinds.find((value) => value === kind);
    if (!supported || supported === draft.value.kind) return;
    draft.value = { ...draft.value, kind: supported, choices: '', raw: '' };
    emit('change', 'kind');
}
</script>

<template>
    <TextField
        :model-value="draft.name"
        name="name"
        label="Название"
        maxlength="50"
        placeholder="Например, источник"
        :errors="errors?.name ? [errors.name] : undefined"
        :disabled="disabled"
        required
        @update:model-value="update('name', $event)"
    />
    <template v-if="!renameOnly">
        <FieldShell label="Тип" v-slot="{ control }">
            <BaseSelect
                :model-value="draft.kind"
                v-bind="control"
                :options="kinds"
                :disabled="disabled"
                @update:model-value="changeKind"
            />
        </FieldShell>
        <TextField
            v-if="draft.kind === 'select'"
            :model-value="draft.choices"
            label="Варианты"
            multiline
            rows="2"
            maxlength="2200"
            placeholder="Один вариант на строку"
            :errors="errors?.choices ? [errors.choices] : undefined"
            :disabled="disabled"
            @update:model-value="update('choices', $event)"
        />
    </template>
</template>
