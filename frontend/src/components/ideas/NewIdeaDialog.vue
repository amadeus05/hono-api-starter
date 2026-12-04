<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useIdeaForm } from '../../composables/useIdeaForm';
import { toast } from '../../composables/useToast';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import IdeaFormFields from './IdeaFormFields.vue';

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
        :error-language="Boolean(error || Object.keys(errors).length)"
    >
        <form
            id="new-idea-form"
            ref="element"
            class="dialog-form"
            novalidate
            @submit.prevent="submit"
        >
            <IdeaFormFields :form="form" :errors="errors" :disabled="saving" @change="clearError" />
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
