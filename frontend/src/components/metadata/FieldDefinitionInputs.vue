<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/vue';
import { fieldKinds, type FieldOption } from '../../models/Idea.model';
import { kindLabels, type FieldDraft } from './fieldDraft';
import BaseButton from '../ui/BaseButton.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import BaseTextControl from '../ui/BaseTextControl.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const draft = defineModel<FieldDraft>({ required: true });
defineProps<{
    disabled: boolean;
    errors?: Partial<Record<keyof FieldDraft, string>>;
}>();
const emit = defineEmits<{ change: [keyof FieldDraft] }>();
const kinds = fieldKinds.map((value) => ({ value, label: kindLabels[value] }));
const optionList = ref<HTMLElement>();

function setName(name: string) {
    draft.value = { ...draft.value, name };
    emit('change', 'name');
}

function setChoices(choices: FieldOption[]) {
    draft.value = { ...draft.value, choices };
    emit('change', 'choices');
}

async function addChoice() {
    setChoices([...draft.value.choices, { id: crypto.randomUUID(), label: '' }]);
    await nextTick();
    optionList.value?.querySelector<HTMLInputElement>('.field-option:last-child input')?.focus();
}

function moveChoice(index: number, direction: -1 | 1) {
    const choices = [...draft.value.choices];
    const [choice] = choices.splice(index, 1);
    choices.splice(index + direction, 0, choice);
    setChoices(choices);
}

function changeKind(kind: string) {
    const supported = fieldKinds.find((value) => value === kind);
    if (!supported || supported === draft.value.kind) return;
    draft.value = { ...draft.value, kind: supported, choices: [], raw: '' };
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
        @update:model-value="setName"
    />
    <FieldShell label="Тип" v-slot="{ control }">
        <BaseSelect
            :model-value="draft.kind"
            v-bind="control"
            :options="kinds"
            :disabled="disabled"
            @update:model-value="changeKind"
        />
    </FieldShell>
    <fieldset v-if="draft.kind === 'select'" class="field-options">
        <legend class="field-label">Варианты</legend>
        <div ref="optionList" class="field-option-list">
            <div v-for="(choice, index) in draft.choices" :key="choice.id" class="field-option">
                <BaseTextControl
                    :value="choice.label"
                    :aria-label="'Вариант ' + (index + 1)"
                    maxlength="70"
                    :disabled="disabled"
                    @input="
                        setChoices(
                            draft.choices.map((item) =>
                                item.id === choice.id
                                    ? { ...item, label: ($event.target as HTMLInputElement).value }
                                    : item,
                            ),
                        )
                    "
                />
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    :aria-label="'Поднять вариант ' + (index + 1)"
                    :disabled="disabled || index === 0"
                    @click="moveChoice(index, -1)"
                >
                    <template #leading><ArrowUp /></template>
                </BaseButton>
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    :aria-label="'Опустить вариант ' + (index + 1)"
                    :disabled="disabled || index === draft.choices.length - 1"
                    @click="moveChoice(index, 1)"
                >
                    <template #leading><ArrowDown /></template>
                </BaseButton>
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    :aria-label="'Удалить вариант ' + (index + 1)"
                    :disabled="disabled"
                    @click="setChoices(draft.choices.filter(({ id }) => id !== choice.id))"
                >
                    <template #leading><Trash2 /></template>
                </BaseButton>
            </div>
        </div>
        <BaseButton
            variant="dashed"
            size="sm"
            block
            :disabled="disabled || draft.choices.length >= 30"
            @click="addChoice"
        >
            <template #leading><Plus /></template>Добавить вариант
        </BaseButton>
        <p v-if="errors?.choices" class="field-error" role="alert">{{ errors.choices }}</p>
    </fieldset>
</template>

<style scoped>
.field-options {
    display: grid;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
    gap: 8px;
}
.field-options legend {
    padding: 0;
    margin-bottom: 6px;
}
.field-option-list {
    display: grid;
    gap: 6px;
}
.field-option-list:empty {
    display: none;
}
.field-option {
    display: grid;
    grid-template-columns: minmax(0, 1fr) repeat(3, auto);
    align-items: center;
    gap: 2px;
}
</style>
