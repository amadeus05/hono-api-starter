<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import {
    Check,
    Clapperboard,
    Inbox,
    Lightbulb,
    LogOut,
    PanelsTopLeft,
    Pencil,
    Plus,
    Sparkles,
} from '@lucide/vue';
import { Routes } from '../router/routes';
import { stageOptions } from '../models/Idea.model';
import { useSession } from '../composables/useSession';
import AuthDialog from './ideas/AuthDialog.vue';
import BaseButton from './ui/BaseButton.vue';

const emit = defineEmits<{ newIdea: [] }>();
const auth = defineModel<boolean>('auth', { required: true });
const route = useRoute();
const router = useRouter();
const { profile, signOut } = useSession();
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

function logout() {
    signOut();
    void router.replace({ name: Routes.library });
}

function signedIn() {
    void router.replace({ name: Routes.library });
}
</script>

<template>
    <div class="studio-shell">
        <a class="skip-link" href="#main">К содержимому</a>
        <aside class="studio-sidebar">
            <RouterLink
                :to="{ name: Routes.library }"
                class="studio-brand"
                aria-label="What If Studio, к библиотеке"
            >
                <img :src="'/workspace/mark.svg'" alt="" width="42" height="42" />
                <span
                    ><strong>what if<span>.</span></strong
                    ><small>STUDIO</small></span
                >
            </RouterLink>

            <BaseButton block class="sidebar-create" @click="emit('newIdea')">
                <template #leading><Plus /></template>Новая идея
            </BaseButton>

            <button
                type="button"
                class="mobile-stages"
                :aria-expanded="sidebarOpen"
                aria-controls="studio-nav"
                @click="sidebarOpen = !sidebarOpen"
            >
                <PanelsTopLeft :size="16" aria-hidden="true" />Разделы
            </button>
            <nav
                id="studio-nav"
                class="studio-nav"
                :class="{ 'is-open': sidebarOpen }"
                aria-label="Разделы студии"
            >
                <RouterLink :to="{ name: Routes.library }" custom v-slot="{ href, navigate }">
                    <a
                        :href="href"
                        class="studio-nav-link"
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
                        <PanelsTopLeft :size="17" aria-hidden="true" />Все идеи
                    </a>
                </RouterLink>
                <p class="studio-nav-caption">Этапы</p>
                <RouterLink
                    v-for="stage in sidebarStages"
                    :key="stage.value"
                    :to="{ name: Routes.library, query: { status: stage.value } }"
                    custom
                    v-slot="{ href, navigate }"
                >
                    <a
                        :href="href"
                        class="studio-nav-link"
                        :aria-current="route.query.status === stage.value ? 'page' : undefined"
                        @click="
                            sidebarOpen = false;
                            navigate($event);
                        "
                    >
                        <component :is="stage.icon" :size="17" aria-hidden="true" />{{
                            stage.label
                        }}
                    </a>
                </RouterLink>
            </nav>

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
                    >
                        <template #leading><LogOut /></template>
                    </BaseButton>
                </template>
                <template v-else>
                    <span class="account-avatar"><Lightbulb :size="16" aria-hidden="true" /></span>
                    <span class="account-name"><strong>Демо-режим</strong></span>
                    <BaseButton variant="secondary" size="sm" @click="auth = true"
                        >Войти</BaseButton
                    >
                </template>
            </div>
        </aside>
        <main id="main" class="studio-main" tabindex="-1"><slot /></main>
    </div>

    <AuthDialog v-model="auth" @signed-in="signedIn" />
</template>
