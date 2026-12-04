<script setup lang="ts">
import { computed } from 'vue';
import type { Script } from '../../models/Script.model';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';

const variant = defineModel<number | null>({ required: true });
const props = defineProps<{
    scripts: readonly Pick<Script, 'id' | 'label'>[];
    disabled?: boolean;
}>();
const ideaScope = 'idea';
const options = computed(() => [
    { value: ideaScope, label: 'К идее' },
    ...props.scripts.map(({ id, label }) => ({ value: String(id), label })),
]);
const scope = computed({
    get: () => (variant.value === null ? ideaScope : String(variant.value)),
    set: (value) => {
        variant.value = value === ideaScope ? null : Number(value);
    },
});
</script>

<template>
    <FieldShell
        v-if="scripts.length"
        name="variantId"
        label="К чему прикрепить"
        v-slot="{ control }"
    >
        <BaseSelect v-model="scope" v-bind="control" :options="options" :disabled="disabled" />
    </FieldShell>
</template>
