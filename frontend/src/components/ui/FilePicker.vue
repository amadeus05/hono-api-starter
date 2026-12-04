<script setup lang="ts">
import { ref } from 'vue';
import { Upload } from '@lucide/vue';
import BaseButton from './BaseButton.vue';
import FieldShell from './FieldShell.vue';

const file = defineModel<File | undefined>({ required: true });
defineProps<{
    accept: string;
    label: string;
    buttonLabel: string;
    hint?: string;
    errors?: string[];
    disabled?: boolean;
}>();
const input = ref<HTMLInputElement>();

function select() {
    if (!input.value) return;
    file.value = input.value.files?.[0];
    input.value.value = '';
}
</script>

<template>
    <FieldShell :label="label" :hint="hint" :errors="errors" v-slot="{ control }">
        <div class="file-picker">
            <input
                ref="input"
                type="file"
                :accept="accept"
                hidden
                :disabled="disabled"
                @change="select"
            />
            <BaseButton
                variant="secondary"
                v-bind="control"
                :disabled="disabled"
                :aria-label="buttonLabel"
                @click="input?.click()"
            >
                <template #leading><Upload /></template>{{ buttonLabel }}
            </BaseButton>
            <span class="file-picker-name" :title="file?.name" role="status">{{
                file?.name || 'Файл не выбран'
            }}</span>
        </div>
    </FieldShell>
</template>

<style scoped>
.file-picker {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 10px;
}
.file-picker-name {
    min-width: 0;
    color: var(--muted);
    font-size: 13px;
    overflow-wrap: anywhere;
}
</style>
