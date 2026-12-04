<script setup lang="ts">
import { ref, watch } from 'vue';
import AppDialog from './AppDialog.vue';
import BaseButton from './BaseButton.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => void | Promise<void>;
    failureMessage: string;
}>();
const busy = ref(false);
const error = ref('');
watch(open, (value) => {
    if (value) error.value = '';
});
async function confirm() {
    busy.value = true;
    error.value = '';
    try {
        await props.action();
        open.value = false;
    } catch {
        error.value = props.failureMessage;
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog v-model="open" :title="title" :description="description" :busy="busy">
        <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton variant="danger" :loading="busy" @click="confirm">{{
                confirmLabel
            }}</BaseButton>
        </template>
    </AppDialog>
</template>
