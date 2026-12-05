<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { TriangleAlert } from '@lucide/vue';
import AppShell from './components/AppShell.vue';
import BaseButton from './components/ui/BaseButton.vue';
import EmptyState from './components/ui/EmptyState.vue';
import ToastHost from './components/ui/ToastHost.vue';
import { usePageLoader } from './composables/usePageLoader';
import { useSession } from './composables/useSession';
import { Routes } from './router/routes';

const { visible } = usePageLoader();
const { profile, checking, failure, checkSession } = useSession();
const create = ref(false);
const createAfterAuth = ref(false);
const route = useRoute();
const router = useRouter();

async function newIdea() {
    if (checking.value || failure.value) return;
    if (route.name !== Routes.library && route.name !== Routes.dashboard) {
        await router.push({ name: Routes.library });
        if (route.name !== Routes.library) return;
    }
    if (profile.value) create.value = true;
    else {
        createAfterAuth.value = true;
        await openLogin();
    }
}

function openLogin() {
    return router.push({ name: Routes.login, query: { next: route.fullPath } });
}

watch([profile, () => route.name], ([user, name]) => {
    if (!user) create.value = false;
    if (name === Routes.login) return;
    if (user && createAfterAuth.value && (name === Routes.library || name === Routes.dashboard))
        create.value = true;
    createAfterAuth.value = false;
});

function restoreSession(event: PageTransitionEvent) {
    if (event.persisted) void checkSession();
}

onMounted(() => {
    void checkSession();
    window.addEventListener('pageshow', restoreSession);
});
onUnmounted(() => window.removeEventListener('pageshow', restoreSession));
</script>

<template>
    <RouterView v-if="route.name === Routes.login" />
    <AppShell v-else @sign-in="openLogin" @new-idea="newIdea">
        <div v-if="checking" class="studio-page studio-session-status">Открываем студию…</div>
        <div v-else-if="failure" class="studio-page">
            <section class="studio-surface">
                <EmptyState title="Личная студия не загрузилась" :description="failure">
                    <template #icon><TriangleAlert :size="22" /></template>
                    <BaseButton variant="secondary" @click="checkSession"
                        >Попробовать снова</BaseButton
                    >
                </EmptyState>
            </section>
        </div>
        <RouterView v-else v-slot="{ Component, route }">
            <component
                v-if="route.name === Routes.library || route.name === Routes.dashboard"
                :is="Component"
                :key="'collection:' + (profile?.id ?? 'demo')"
                v-model:create="create"
                @new-idea="newIdea"
            />
            <component
                v-else
                :is="Component"
                :key="'page:' + (profile?.id ?? 'demo')"
                @sign-in="openLogin"
            />
        </RouterView>
    </AppShell>

    <div class="page-loading" role="status">
        <Transition name="fade">
            <span v-if="visible" class="page-loading-bar"
                ><span class="sr-only">Загрузка страницы</span></span
            >
        </Transition>
    </div>
    <ToastHost />
</template>
