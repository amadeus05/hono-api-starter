<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { z } from 'zod';
import type { ErrorText } from '../../api/http';
import { useSession } from '../../composables/useSession';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import { apiFieldErrors, useFormErrors, zodErrors } from '../../validation/errors';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import TextField from '../ui/TextField.vue';

const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ signedIn: [] }>();
const { signIn } = useSession();
const mode = ref<'login' | 'register'>('login');
const form = ref({ name: '', email: '', password: '' });
const { issues, errors, clearError } = useFormErrors();
const busy = ref(false);
const requestError = ref<ErrorText>();
const error = computed(() =>
    requestError.value ? translateError(requestError.value) : errors.value.root?.[0],
);
const element = ref<HTMLFormElement>();
const loginSchema = z.object({
    email: z.string().trim().email('Введи корректную почту.').max(254, 'Максимум 254 символа.'),
    password: z.string().min(1, 'Введи пароль.').max(128, 'Максимум 128 символов.'),
});
const registerSchema = loginSchema.extend({
    name: z.string().trim().min(2, 'Введи имя.').max(100, 'Максимум 100 символов.'),
    password: z
        .string()
        .min(12, 'Пароль должен содержать минимум 12 символов.')
        .max(128, 'Максимум 128 символов.'),
});

function switchMode() {
    mode.value = mode.value === 'register' ? 'login' : 'register';
    issues.value = {};
    requestError.value = undefined;
}

function reset() {
    issues.value = {};
    requestError.value = undefined;
    form.value.password = '';
    mode.value = 'login';
}

async function focusError() {
    const first = Object.keys(errors.value)[0];
    await nextTick();
    if (first)
        element.value
            ?.querySelector<HTMLElement>('[data-field="' + CSS.escape(first) + '"]')
            ?.focus();
}

async function submit() {
    if (busy.value) return;
    const parsed = (mode.value === 'register' ? registerSchema : loginSchema).safeParse(form.value);
    requestError.value = undefined;
    issues.value = {};
    if (!parsed.success) {
        issues.value = zodErrors(parsed.error.issues);
        await focusError();
        return;
    }

    busy.value = true;
    try {
        await signIn(mode.value, parsed.data);
        toast.success(mode.value === 'register' ? 'Аккаунт создан' : 'Ты вошёл в студию');
        open.value = false;
        emit('signedIn');
        reset();
    } catch (failure) {
        issues.value = apiFieldErrors(failure);
        if (Object.keys(issues.value).length) await focusError();
        else requestError.value = describeError(failure);
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        :title="mode === 'register' ? 'Создать аккаунт' : 'Войти в студию'"
        :description="
            mode === 'register'
                ? 'Идеи и сценарии будут храниться в личной библиотеке.'
                : 'Открой свою библиотеку идей.'
        "
        :busy="busy"
        :error-language="Boolean(error || Object.keys(errors).length)"
        @update:model-value="!$event && reset()"
    >
        <form id="auth-form" ref="element" class="dialog-form" novalidate @submit.prevent="submit">
            <TextField
                v-if="mode === 'register'"
                v-model="form.name"
                name="name"
                label="Имя"
                autocomplete="name"
                :errors="errors.name"
                @update:model-value="clearError('name')"
            />
            <TextField
                v-model="form.email"
                name="email"
                label="Почта"
                type="email"
                autocomplete="username"
                :errors="errors.email"
                @update:model-value="clearError('email')"
            />
            <TextField
                v-model="form.password"
                name="password"
                label="Пароль"
                type="password"
                :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
                :errors="errors.password"
                @update:model-value="clearError('password')"
            />
            <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
        </form>
        <template #footer>
            <BaseButton variant="ghost" class="auth-switch" :disabled="busy" @click="switchMode">
                {{ mode === 'register' ? 'Уже есть аккаунт' : 'Создать аккаунт' }}
            </BaseButton>
            <BaseButton type="submit" form="auth-form" :loading="busy">
                {{ mode === 'register' ? 'Создать аккаунт' : 'Войти' }}
            </BaseButton>
        </template>
    </AppDialog>
</template>
