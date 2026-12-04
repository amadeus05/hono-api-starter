<script setup lang="ts">
import { computed } from 'vue';
import { X } from '@lucide/vue';
import { fieldKinds, type Field } from '../../models/Idea.model';
import { fieldChoices, kindLabels, type FieldDraft } from './fieldDraft';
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
const kindOptions = fieldKinds.map((value) => ({ value, label: kindLabels[value] }));
const blank = { value: 'empty', label: 'Без значения' };
const options = computed(() => {
    const choices =
        draft.value.kind === 'boolean' ? ['true', 'false'] : fieldChoices(draft.value.choices);
    return [
        blank,
        ...[...new Set(choices)].map((value) => ({
            value: 'value:' + value,
            label: draft.value.kind === 'boolean' ? (value === 'true' ? 'Да' : 'Нет') : value,
        })),
    ];
});
const chosen = computed({
    get: () => (draft.value.raw ? 'value:' + draft.value.raw : blank.value),
    set: (value) => update('raw', value === blank.value ? '' : value.slice('value:'.length)),
});

function update(field: keyof FieldDraft, value: string) {
    draft.value = { ...draft.value, [field]: value };
    emit('change', field);
}

function changeKind(kind: string) {
    const supported = fieldKinds.find((value) => value === kind);
    if (!supported || supported === draft.value.kind) return;
    draft.value = { ...draft.value, kind: supported, choices: '', raw: '' };
    emit('change', 'kind');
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
        <TextField
            :model-value="draft.name"
            label="Название"
            maxlength="50"
            placeholder="Например, источник"
            :errors="errors?.name ? [errors.name] : undefined"
            :disabled="disabled"
            required
            @update:model-value="update('name', $event)"
        />
        <FieldShell label="Тип" v-slot="{ control }">
            <BaseSelect
                :model-value="draft.kind"
                v-bind="control"
                :options="kindOptions"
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
