<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { Pencil, Plus, Star, Trash2 } from '@lucide/vue';
import { maxIdeaTitleVariants, titleKey } from '../../models/Idea.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';
import '../../styles/metadata.css';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    workingTitle: string;
    savedTitle: string;
    variants: readonly string[];
}>();
const emit = defineEmits<{ apply: [workingTitle: string, variants: string[]] }>();

const primary = ref('');
const variants = ref<string[]>([]);
const draftIndex = ref<number>();
const draft = ref('');
const draftForm = ref<HTMLFormElement>();
const error = ref('');

watch(open, (visible) => {
    if (!visible) return;
    primary.value = props.workingTitle.trim();
    const key = titleKey(primary.value);
    variants.value = props.variants.filter((title) => titleKey(title) !== key);
    const savedKey = titleKey(props.savedTitle);
    if (savedKey !== key && !variants.value.some((title) => titleKey(title) === savedKey)) {
        variants.value.push(props.savedTitle);
    }
    draftIndex.value = undefined;
    error.value = '';
});

async function edit(index = -1) {
    draftIndex.value = index;
    draft.value = variants.value[index] ?? '';
    error.value = '';
    await nextTick();
    draftForm.value?.querySelector('input')?.focus();
}

function saveVariant() {
    const index = draftIndex.value;
    if (index === undefined) return;
    const value = draft.value.trim();
    if (!value || value.length > 200) {
        error.value = value ? 'Максимум 200 символов.' : 'Введи название.';
        return;
    }
    const key = titleKey(value);
    if (
        key === titleKey(primary.value) ||
        variants.value.some((item, i) => i !== index && titleKey(item) === key)
    ) {
        error.value = 'Такое название уже есть.';
        return;
    }

    if (index < 0) variants.value.push(value);
    else variants.value.splice(index, 1, value);
    draftIndex.value = undefined;
}

function promote(index: number) {
    const previous = primary.value;
    primary.value = variants.value[index];
    variants.value.splice(index, 1, ...(previous ? [previous] : []));
}

function apply() {
    emit('apply', primary.value, [...variants.value]);
    open.value = false;
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Варианты названия"
        description="Изменения сохранятся вместе с идеей."
        side="right"
    >
        <template #trigger><slot name="trigger" /></template>
        <div class="dialog-form">
            <div v-if="primary" class="metadata-property-value">
                <small>Основное название</small>
                <strong>{{ primary }}</strong>
            </div>
            <BaseButton
                v-if="draftIndex === undefined"
                variant="dashed"
                block
                :disabled="variants.length >= maxIdeaTitleVariants"
                @click="edit()"
                ><template #leading><Plus /></template>Добавить вариант</BaseButton
            >
            <form
                v-else
                ref="draftForm"
                class="dialog-form"
                novalidate
                @submit.prevent="saveVariant"
            >
                <TextField
                    v-model="draft"
                    name="variant"
                    label="Название варианта"
                    maxlength="200"
                    required
                    :errors="error ? [error] : undefined"
                    @update:model-value="error = ''"
                />
                <div class="metadata-inline-actions">
                    <BaseButton variant="secondary" size="sm" @click="draftIndex = undefined"
                        >Отмена</BaseButton
                    >
                    <BaseButton type="submit" size="sm">{{
                        draftIndex < 0 ? 'Добавить' : 'Сохранить вариант'
                    }}</BaseButton>
                </div>
            </form>
            <ul v-if="variants.length" class="metadata-list" aria-label="Другие названия">
                <li v-for="(title, index) in variants" :key="title" class="metadata-row">
                    <div class="metadata-property-value">{{ title }}</div>
                    <div class="metadata-row-actions">
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            :disabled="draftIndex !== undefined"
                            :aria-label="'Сделать основным ' + title"
                            title="Сделать основным"
                            @click="promote(index)"
                            ><template #leading><Star /></template
                        ></BaseButton>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            :disabled="draftIndex !== undefined"
                            :aria-label="'Редактировать ' + title"
                            title="Редактировать"
                            @click="edit(index)"
                            ><template #leading><Pencil /></template
                        ></BaseButton>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            :disabled="draftIndex !== undefined"
                            :aria-label="'Убрать ' + title"
                            title="Убрать вариант"
                            @click="variants.splice(index, 1)"
                            ><template #leading><Trash2 /></template
                        ></BaseButton>
                    </div>
                </li>
            </ul>
        </div>
        <template #footer>
            <BaseButton variant="secondary" @click="open = false">Отмена</BaseButton>
            <BaseButton :disabled="draftIndex !== undefined" @click="apply">Применить</BaseButton>
        </template>
    </AppDialog>
</template>
