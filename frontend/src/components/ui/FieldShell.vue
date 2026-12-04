<script setup lang="ts">
import { useId } from 'vue';

defineProps<{
    label: string;
    name?: string;
    hint?: string;
    errors?: string[];
}>();

const id = useId();
</script>

<template>
    <div class="field">
        <label :for="id" class="field-label">{{ label }}</label>
        <slot
            :control="{
                id,
                'data-field': name,
                'aria-invalid': errors?.length ? true : undefined,
                'aria-describedby':
                    [hint ? id + '-hint' : '', errors?.length ? id + '-error' : '']
                        .filter(Boolean)
                        .join(' ') || undefined,
            }"
        />
        <p v-if="hint" :id="id + '-hint'" class="field-hint">{{ hint }}</p>
        <ul v-if="errors?.length" :id="id + '-error'" class="field-errors">
            <li v-for="(message, index) in errors" :key="index">{{ message }}</li>
        </ul>
    </div>
</template>
