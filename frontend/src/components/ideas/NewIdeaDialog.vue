<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { stageOptions } from '../../models/Idea.model';
import { useIdeaForm } from '../../composables/useIdeaForm';
import { toast } from '../../composables/useToast';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ created: [] }>();
const { form, save, load, saving, error, errors, clearError } = useIdeaForm();
const element = ref<HTMLFormElement>();

watch(open, (value) => {
    if (value) void load();
});

async function submit() {
    const idea = await save();
    if (idea) {
        open.value = false;
        toast.success('Идея создана', idea.workingTitle);
        emit('created');
        return;
    }
    const first = Object.keys(errors.value)[0];
    await nextTick();
    if (first)
        element.value
            ?.querySelector<HTMLElement>('[data-field="' + CSS.escape(first) + '"]')
            ?.focus();
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Новая идея"
        description="Добавь задумку для следующего мультфильма."
        :busy="saving"
    >
        <form
            id="new-idea-form"
            ref="element"
            class="dialog-form"
            novalidate
            @submit.prevent="submit"
        >
            <TextField
                v-model="form.workingTitle"
                name="workingTitle"
                label="Рабочее название"
                maxlength="200"
                placeholder="Что, если…?"
                :errors="errors.workingTitle"
                required
                @update:model-value="clearError('workingTitle')"
            />
            <TextField
                v-model="form.premise"
                name="premise"
                label="Задумка"
                multiline
                rows="3"
                maxlength="2000"
                placeholder="О чём этот мультфильм?"
                :errors="errors.premise"
                @update:model-value="clearError('premise')"
            />
            <FieldShell name="status" label="Этап" :errors="errors.status" v-slot="{ control }">
                <BaseSelect
                    v-model="form.status"
                    v-bind="control"
                    :options="stageOptions"
                    :disabled="saving"
                    @update:model-value="clearError('status')"
                />
            </FieldShell>
            <p v-if="error || errors.root?.[0]" class="studio-alert" role="alert">
                {{ error || errors.root?.[0] }}
            </p>
        </form>
        <template #footer>
            <BaseButton variant="secondary" :disabled="saving" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" form="new-idea-form" :loading="saving"
                >Создать идею</BaseButton
            >
        </template>
    </AppDialog>
</template>
