<script setup lang="ts">
import BaseTextControl from './BaseTextControl.vue';
import FieldShell from './FieldShell.vue';

defineOptions({ inheritAttrs: false });
const value = defineModel<string>({ required: true });
defineProps<{
    label: string;
    name?: string;
    hint?: string;
    errors?: string[];
    multiline?: boolean;
}>();
</script>

<template>
    <FieldShell :label="label" :name="name" :hint="hint" :errors="errors" v-slot="{ control }">
        <BaseTextControl
            :multiline="multiline"
            :value="value"
            v-bind="{ ...$attrs, ...control }"
            @input="value = ($event.target as HTMLInputElement | HTMLTextAreaElement).value"
        />
    </FieldShell>
</template>
