<script setup lang="ts">
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import { Routes } from '../router/routes';
</script>

<template>
    <div class="page">
        <section class="surface">
            <EmptyState title="Страница не найдена" description="Проверьте адрес или вернитесь к записям.">
                <BaseButton :to="{ name: Routes.items }">К записям</BaseButton>
            </EmptyState>
        </section>
    </div>
</template>
