<script setup lang="ts">
import { PanelsTopLeft, Layers3, LayoutGrid, Database } from '@lucide/vue';
import { RouterLink, useRoute } from 'vue-router';
import { computed } from 'vue';
import { Routes } from '../router/routes';
import { isDemo } from '../api/itemsApi';

const route = useRoute();
const section = computed(() => route.name === Routes.components ? 'Компоненты' : 'Записи');
const itemsActive = computed(() =>
    route.name === Routes.items || route.name === Routes.createItem || route.name === Routes.editItem,
);
</script>

<template>
    <div class="app-shell">
        <a class="skip-link" href="#main">К содержимому</a>
        <aside class="sidebar">
            <RouterLink :to="{ name: Routes.items }" class="brand" aria-label="Forma, к записям">
                <span class="brand-icon"><Layers3 :size="20" :stroke-width="2.3" /></span>
                <span class="brand-text">Forma<span>.</span></span>
            </RouterLink>

            <nav class="navigation" aria-label="Основная навигация">
                <RouterLink :to="{ name: Routes.items }" class="nav-link" :class="{ 'is-active': itemsActive }">
                    <PanelsTopLeft :size="18" aria-hidden="true" /><span>Записи</span>
                </RouterLink>
                <RouterLink :to="{ name: Routes.components }" class="nav-link" exact-active-class="is-active">
                    <LayoutGrid :size="18" aria-hidden="true" /><span>Компоненты</span>
                </RouterLink>
            </nav>

            <div v-if="isDemo" class="sidebar-footer">
                <span class="workspace-icon"><Database :size="15" aria-hidden="true" /></span>
                <div><strong>Локальное демо</strong><small>Данные в этом браузере</small></div>
            </div>
        </aside>
        <div class="main-column">
            <header class="topbar">
                <span class="topbar-section">{{ section }}</span>
            </header>
            <main id="main" class="main-content" tabindex="-1"><slot /></main>
        </div>
    </div>
</template>
