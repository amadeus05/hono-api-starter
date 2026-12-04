<script setup lang="ts">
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
        <textarea
            v-if="multiline"
            v-model="value"
            class="control textarea"
            v-bind="{ ...$attrs, ...control }"
        />
        <input v-else v-model="value" class="control" v-bind="{ ...$attrs, ...control }" />
    </FieldShell>
</template>
