<script setup lang="ts">
import { RouterView } from 'vue-router';
import AppShell from './components/AppShell.vue';
import ToastHost from './components/ui/ToastHost.vue';
import { usePageLoader } from './composables/usePageLoader';

const { visible } = usePageLoader();
</script>

<template>
    <AppShell><RouterView /></AppShell>

    <div class="page-loading" role="status">
        <Transition name="fade">
            <span v-if="visible" class="page-loading-bar"><span class="sr-only">Загрузка страницы</span></span>
        </Transition>
    </div>
    <ToastHost />
</template>
