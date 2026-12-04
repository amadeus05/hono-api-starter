<script setup lang="ts">
import { stageOptions, type IdeaStore } from '../../models/Idea.model';
import type { FormErrors } from '../../validation/errors';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

defineProps<{ form: IdeaStore; errors: FormErrors; disabled: boolean }>();
const emit = defineEmits<{ change: [field: keyof IdeaStore] }>();
</script>

<template>
    <TextField
        v-model="form.workingTitle"
        name="workingTitle"
        label="Рабочее название"
        maxlength="200"
        placeholder="Что, если…?"
        :errors="errors.workingTitle"
        :disabled="disabled"
        required
        @update:model-value="emit('change', 'workingTitle')"
    />
    <slot name="after-title" />
    <TextField
        v-model="form.premise"
        name="premise"
        label="Задумка"
        multiline
        rows="3"
        maxlength="2000"
        placeholder="О чём этот мультфильм?"
        :errors="errors.premise"
        :disabled="disabled"
        @update:model-value="emit('change', 'premise')"
    />
    <FieldShell name="status" label="Этап" :errors="errors.status" v-slot="{ control }">
        <BaseSelect
            v-model="form.status"
            v-bind="control"
            :options="stageOptions"
            :disabled="disabled"
            @update:model-value="emit('change', 'status')"
        />
    </FieldShell>
</template>
