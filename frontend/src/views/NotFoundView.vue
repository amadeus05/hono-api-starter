<script setup lang="ts">
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import { Routes } from '../router/routes';
</script>

<template>
    <div class="studio-page">
        <section class="studio-surface">
            <EmptyState
                title="Страница не найдена"
                description="Проверь адрес или вернись к библиотеке."
            >
                <BaseButton :to="{ name: Routes.library }">К библиотеке</BaseButton>
            </EmptyState>
        </section>
    </div>
</template>
