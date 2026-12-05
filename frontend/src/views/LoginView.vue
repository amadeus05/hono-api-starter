<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { z } from 'zod';
import type { ErrorText } from '../api/http';
import { useColorTheme } from '../composables/useColorTheme';
import { useSession } from '../composables/useSession';
import { toast } from '../composables/useToast';
import { describeError, translateError } from '../format/apiErrors';
import { apiFieldErrors, useFormErrors, zodErrors } from '../validation/errors';
import { useRoute, useRouter } from 'vue-router';
import ErrorLanguageButton from '../components/ui/ErrorLanguageButton.vue';
import { Routes } from '../router/routes';
import BaseButton from '../components/ui/BaseButton.vue';
import TextField from '../components/ui/TextField.vue';

const route = useRoute();
const router = useRouter();
const { signIn, profile, checking } = useSession();
useColorTheme();
const mark = '/workspace/mark.svg';

function destination() {
    const next = route.query.next;
    if (typeof next !== 'string' || !next.startsWith('/') || /^[/]([/\\])/.test(next))
        return { name: Routes.dashboard };
    const target = router.resolve(next);
    if (target.name === Routes.login || target.name === Routes.notFound || !target.name)
        return { name: Routes.dashboard };
    if (target.name === Routes.library) {
        const { tagId, tagScope, fieldId, fieldScope, fieldValue, fieldMin, fieldMax, ...query } =
            target.query;
        return { name: Routes.library, query, hash: target.hash };
    }
    return { path: target.path, query: target.query, hash: target.hash };
}

const mode = ref<'login' | 'register'>('login');
const registrationEnabled = ref(false);
onMounted(async () => {
    try {
        const response = await fetch('/api/v1/auth/settings');
        if (response.ok)
            registrationEnabled.value = (await response.json()).registrationEnabled === true;
    } catch {
        registrationEnabled.value = false;
    }
});
const form = ref({ name: '', email: '', password: '' });
const { issues, errors, clearError } = useFormErrors();
const busy = ref(false);
watch(
    [profile, checking],
    ([user, pending]) => {
        if (user && !pending && !busy.value) void router.replace(destination());
    },
    { immediate: true },
);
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
        await router.replace(destination());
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
    <main class="login-page">
        <section class="login-panel studio-surface" aria-labelledby="login-title">
            <div class="login-brand">
                <img :src="mark" alt="" width="40" height="40" />
                <span>What If Studio</span>
                <ErrorLanguageButton
                    v-if="error || Object.keys(errors).length"
                    class="login-language"
                />
            </div>
            <h1 id="login-title">
                {{ mode === 'register' ? 'Создать аккаунт' : 'Войти в студию' }}
            </h1>
            <form
                id="auth-form"
                ref="element"
                class="dialog-form"
                novalidate
                @submit.prevent="submit"
            >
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
                <BaseButton type="submit" :loading="busy" :disabled="checking">
                    {{ mode === 'register' ? 'Создать аккаунт' : 'Войти' }}
                </BaseButton>
            </form>
            <BaseButton
                v-if="registrationEnabled"
                variant="ghost"
                :disabled="busy"
                @click="switchMode"
            >
                {{ mode === 'register' ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт' }}
            </BaseButton>
        </section>
    </main>
</template>

<style scoped>
.login-page {
    min-height: 100dvh;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 1.5rem;
}
.login-panel {
    width: min(100%, 29rem);
}
.login-brand {
    display: flex;
    align-items: center;
    gap: 0.65rem;
}
.login-panel {
    display: grid;
    gap: 1.25rem;
    padding: clamp(1.25rem, 5vw, 2.25rem);
}
.login-brand {
    font-weight: 700;
}
.login-brand img {
    border-radius: 0.75rem;
}
.login-language {
    margin-inline-start: auto;
}
h1 {
    margin: 0;
    font-size: clamp(1.75rem, 5vw, 2.25rem);
    line-height: 1.15;
}
</style>
