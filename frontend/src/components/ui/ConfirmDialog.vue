<script setup lang="ts">
import { ref, watch } from 'vue';
import { asApiError, type ErrorText } from '../../api/http';
import { describeError, translateError } from '../../format/apiErrors';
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
const error = ref<ErrorText>();
watch(open, (value) => {
    if (value) error.value = undefined;
});
async function confirm() {
    busy.value = true;
    error.value = undefined;
    try {
        await props.action();
        open.value = false;
    } catch (failure) {
        error.value = asApiError(failure)
            ? describeError(failure)
            : { message: props.failureMessage };
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        :title="title"
        :description="description"
        :busy="busy"
        :error-language="Boolean(error?.code)"
    >
        <p v-if="error" class="studio-alert" role="alert">{{ translateError(error) }}</p>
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
