<script setup lang="ts">
import { computed } from 'vue';
import { X } from '@lucide/vue';
import type { Field } from '../../models/Idea.model';
import type { FieldDraft } from './fieldDraft';
import FieldDefinitionInputs from './FieldDefinitionInputs.vue';
import BaseButton from '../ui/BaseButton.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const draft = defineModel<FieldDraft>({ required: true });
defineProps<{
    title: string;
    disabled: boolean;
    errors?: Partial<Record<keyof FieldDraft, string>>;
}>();
const emit = defineEmits<{ discard: []; change: [keyof FieldDraft] }>();
const blank = { value: 'empty', label: 'Без значения' };
const options = computed(() => {
    const choices =
        draft.value.kind === 'boolean'
            ? [
                  { id: 'true', label: 'Да' },
                  { id: 'false', label: 'Нет' },
              ]
            : draft.value.choices.filter(({ label }) => label.trim());
    return [
        blank,
        ...choices.map(({ id, label }) => ({
            value: 'value:' + id,
            label,
        })),
    ];
});
const chosen = computed({
    get: () => (draft.value.raw ? 'value:' + draft.value.raw : blank.value),
    set: (value) => update('raw', value === blank.value ? '' : value.slice('value:'.length)),
});

function update(field: 'raw', value: string) {
    draft.value = { ...draft.value, [field]: value };
    emit('change', field);
}

function inputType(kind: Field['kind']) {
    if (kind === 'link') return 'url';
    if (kind === 'number' || kind === 'date') return kind;
    return 'text';
}
</script>

<template>
    <section class="metadata-inline dialog-form" :aria-label="title">
        <header class="metadata-inline-heading">
            <h3 class="panel-title">{{ title }}</h3>
            <BaseButton
                variant="ghost"
                size="sm"
                icon-only
                aria-label="Отменить правку поля"
                :disabled="disabled"
                @click="emit('discard')"
            >
                <template #leading><X /></template>
            </BaseButton>
        </header>
        <FieldDefinitionInputs
            v-model="draft"
            :disabled="disabled"
            :errors="errors"
            @change="emit('change', $event)"
        />
        <FieldShell
            v-if="draft.kind === 'select' || draft.kind === 'boolean'"
            label="Значение"
            :errors="errors?.raw ? [errors.raw] : undefined"
            v-slot="{ control }"
        >
            <BaseSelect v-model="chosen" v-bind="control" :options="options" :disabled="disabled" />
        </FieldShell>
        <TextField
            v-else
            :model-value="draft.raw"
            label="Значение"
            :type="inputType(draft.kind)"
            :step="draft.kind === 'number' ? 'any' : undefined"
            maxlength="1000"
            :placeholder="draft.kind === 'link' ? 'https://…' : undefined"
            :errors="errors?.raw ? [errors.raw] : undefined"
            :disabled="disabled"
            @update:model-value="update('raw', $event)"
        />
    </section>
</template>
