<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import {
    ChartNoAxesColumnIncreasing,
    Check,
    ChevronLeft,
    ChevronRight,
    Clapperboard,
    Inbox,
    Layers3,
    Lightbulb,
    LogIn,
    LogOut,
    Moon,
    PanelsTopLeft,
    Pencil,
    Plus,
    Sparkles,
    Sun,
    Tag,
} from '@lucide/vue';
import { Routes } from '../router/routes';
import { stageOptions } from '../models/Idea.model';
import { useSession } from '../composables/useSession';
import { toast } from '../composables/useToast';
import { useColorTheme } from '../composables/useColorTheme';
import AuthDialog from './ideas/AuthDialog.vue';
import BaseButton from './ui/BaseButton.vue';
import ErrorLanguageButton from './ui/ErrorLanguageButton.vue';

const emit = defineEmits<{ newIdea: [] }>();
const auth = defineModel<boolean>('auth', { required: true });
const route = useRoute();
const router = useRouter();
const { profile, signOut } = useSession();
const { isDark, toggleTheme } = useColorTheme();
const themeLabel = computed(() =>
    isDark.value ? 'Включить светлую тему' : 'Включить тёмную тему',
);
const icons = {
    inbox: Inbox,
    writing: Pencil,
    ready: Check,
    producing: Clapperboard,
    published: Sparkles,
};
const sidebarStages = stageOptions.map((stage) => ({ ...stage, icon: icons[stage.value] }));
const initials = computed(() =>
    profile.value?.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase(),
);
const sidebarOpen = ref(false);
const loggingOut = ref(false);
const collapsed = ref(localStorage.getItem('what-if-sidebar') === 'collapsed');
const expanding = ref(false);
let expandTimer: ReturnType<typeof setTimeout> | undefined;
onScopeDispose(() => clearTimeout(expandTimer));
const sidebarLabel = computed(() => (collapsed.value ? 'Развернуть меню' : 'Свернуть меню'));

function toggleSidebar() {
    clearTimeout(expandTimer);
    expanding.value = collapsed.value && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    collapsed.value = !collapsed.value;
    if (expanding.value) expandTimer = setTimeout(() => (expanding.value = false), 260);
    localStorage.setItem('what-if-sidebar', collapsed.value ? 'collapsed' : 'expanded');
}

async function logout() {
    if (loggingOut.value) return;
    loggingOut.value = true;
    try {
        await router.push({ name: Routes.dashboard });
        if (route.name === Routes.dashboard) await signOut();
    } catch {
        toast.error('Не удалось выйти. Попробуй ещё раз.');
    } finally {
        loggingOut.value = false;
    }
}

function signedIn() {
    if (route.name === Routes.idea && route.query.demo === '1') {
        void router.replace({ name: Routes.library });
    } else if (route.name === Routes.library && (route.query.tagId || route.query.fieldId)) {
        void router.replace({
            query: {
                ...route.query,
                tagId: undefined,
                tagScope: undefined,
                fieldId: undefined,
                fieldScope: undefined,
                fieldValue: undefined,
                fieldMin: undefined,
                fieldMax: undefined,
            },
        });
    }
}
</script>

<template>
    <div
        class="studio-shell"
        :class="{
            'studio-shell--collapsed': collapsed,
            'studio-shell--compact': collapsed || expanding,
        }"
    >
        <a class="skip-link" href="#main">К содержимому</a>
        <aside class="studio-sidebar">
            <div class="studio-sidebar-head">
                <RouterLink
                    :to="{ name: Routes.dashboard }"
                    class="studio-brand"
                    aria-label="What If Studio, к аналитике"
                >
                    <img :src="'/workspace/mark.svg'" alt="" width="42" height="42" />
                    <span
                        ><strong>what if<span>.</span></strong
                        ><small>STUDIO</small></span
                    >
                </RouterLink>
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    class="studio-sidebar-toggle"
                    :aria-label="sidebarLabel"
                    :title="sidebarLabel"
                    :aria-expanded="!collapsed"
                    aria-controls="studio-nav"
                    @click="toggleSidebar"
                >
                    <template #leading
                        ><ChevronRight v-if="collapsed" /><ChevronLeft v-else
                    /></template>
                </BaseButton>
            </div>

            <BaseButton block class="sidebar-create" title="Новая идея" @click="emit('newIdea')">
                <template #leading><Plus /></template>Новая идея
            </BaseButton>

            <BaseButton
                variant="ghost"
                size="sm"
                class="mobile-stages"
                :aria-expanded="sidebarOpen"
                aria-controls="studio-nav"
                @click="sidebarOpen = !sidebarOpen"
            >
                <template #leading><PanelsTopLeft /></template>Разделы
            </BaseButton>
            <nav
                id="studio-nav"
                class="studio-nav"
                :class="{ 'is-open': sidebarOpen }"
                aria-label="Разделы студии"
            >
                <BaseButton
                    variant="navigation"
                    block
                    :to="{ name: Routes.dashboard }"
                    :aria-current="route.name === Routes.dashboard ? 'page' : undefined"
                    @click="sidebarOpen = false"
                >
                    <template #leading><ChartNoAxesColumnIncreasing /></template>Аналитика
                </BaseButton>
                <RouterLink :to="{ name: Routes.library }" custom v-slot="{ href, navigate }">
                    <BaseButton
                        variant="navigation"
                        block
                        :href="href"
                        :aria-current="
                            route.name === Routes.library && !route.query.status
                                ? 'page'
                                : undefined
                        "
                        @click="
                            sidebarOpen = false;
                            navigate($event);
                        "
                    >
                        <template #leading><PanelsTopLeft /></template>Все идеи
                    </BaseButton>
                </RouterLink>
                <BaseButton
                    variant="navigation"
                    block
                    :to="{ name: Routes.tags }"
                    :aria-current="route.name === Routes.tags ? 'page' : undefined"
                    @click="sidebarOpen = false"
                >
                    <template #leading><Tag /></template>Теги
                </BaseButton>
                <BaseButton
                    variant="navigation"
                    block
                    :to="{ name: Routes.fields }"
                    :aria-current="route.name === Routes.fields ? 'page' : undefined"
                    @click="sidebarOpen = false"
                >
                    <template #leading><Layers3 /></template>Кастомные поля
                </BaseButton>
                <p class="studio-nav-caption">Этапы</p>
                <RouterLink
                    v-for="stage in sidebarStages"
                    :key="stage.value"
                    :to="{ name: Routes.library, query: { status: stage.value } }"
                    custom
                    v-slot="{ href, navigate }"
                >
                    <BaseButton
                        variant="navigation"
                        block
                        :href="href"
                        :aria-current="
                            route.name === Routes.library && route.query.status === stage.value
                                ? 'page'
                                : undefined
                        "
                        @click="
                            sidebarOpen = false;
                            navigate($event);
                        "
                    >
                        <template #leading><component :is="stage.icon" /></template
                        >{{ stage.label }}
                    </BaseButton>
                </RouterLink>
            </nav>

            <div class="studio-sidebar-footer">
                <div class="studio-preferences">
                    <BaseButton
                        variant="navigation"
                        size="sm"
                        class="studio-theme-switch"
                        :aria-label="themeLabel"
                        :title="themeLabel"
                        @click="toggleTheme"
                    >
                        <template #leading><Sun v-if="isDark" /><Moon v-else /></template>
                        {{ isDark ? 'Светлая тема' : 'Тёмная тема' }}
                    </BaseButton>
                    <ErrorLanguageButton />
                </div>
                <div class="studio-account">
                    <template v-if="profile">
                        <span class="account-avatar">{{ initials }}</span>
                        <span class="account-name"
                            ><strong>{{ profile.name }}</strong
                            ><small>Личная студия</small></span
                        >
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            aria-label="Выйти"
                            @click="logout"
                            :loading="loggingOut"
                        >
                            <template #leading><LogOut /></template>
                        </BaseButton>
                    </template>
                    <template v-else>
                        <span class="account-avatar"
                            ><Lightbulb :size="16" aria-hidden="true"
                        /></span>
                        <span class="account-name"><strong>Демо-режим</strong></span>
                        <BaseButton
                            variant="secondary"
                            size="sm"
                            class="studio-sign-in"
                            title="Войти"
                            @click="auth = true"
                        >
                            <template #leading><LogIn /></template>Войти
                        </BaseButton>
                    </template>
                </div>
            </div>
        </aside>
        <main id="main" class="studio-main" tabindex="-1"><slot /></main>
    </div>

    <AuthDialog v-model="auth" @signed-in="signedIn" />
</template>
