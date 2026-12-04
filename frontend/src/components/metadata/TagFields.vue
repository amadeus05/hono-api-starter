<script setup lang="ts">
import type { TagDraft } from '../../models/Idea.model';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const draft = defineModel<TagDraft>({ required: true });
defineProps<{ disabled: boolean; error?: string }>();
const emit = defineEmits<{ change: [] }>();
const colors = [
    { value: 'violet', label: 'Фиолетовый' },
    { value: 'blue', label: 'Синий' },
    { value: 'green', label: 'Зелёный' },
    { value: 'orange', label: 'Оранжевый' },
    { value: 'pink', label: 'Розовый' },
    { value: 'gray', label: 'Серый' },
];

function update(field: keyof TagDraft, value: string) {
    draft.value = { ...draft.value, [field]: value };
    emit('change');
}
</script>

<template>
    <TextField
        :model-value="draft.name"
        name="name"
        label="Название"
        maxlength="40"
        placeholder="Например, фантастика"
        :errors="error ? [error] : undefined"
        :disabled="disabled"
        required
        @update:model-value="update('name', $event)"
    />
    <FieldShell label="Цвет" v-slot="{ control }">
        <BaseSelect
            :model-value="draft.color"
            v-bind="control"
            :options="colors"
            :disabled="disabled"
            @update:model-value="update('color', $event)"
        >
            <template #leading
                ><span class="idea-tag metadata-color" :data-color="draft.color"
            /></template>
        </BaseSelect>
    </FieldShell>
</template>
