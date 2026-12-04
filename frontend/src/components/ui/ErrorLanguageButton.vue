<script setup lang="ts">
import { computed } from 'vue';
import { errorLanguage, toggleErrorLanguage } from '../../format/apiErrors';
import BaseButton from './BaseButton.vue';

const label = computed(() =>
    errorLanguage.value === 'ru'
        ? 'Переключить язык ошибок на английский'
        : 'Switch error language to Russian',
);
</script>

<template>
    <BaseButton
        variant="ghost"
        size="sm"
        :aria-label="label"
        :title="label"
        :lang="errorLanguage"
        @click="toggleErrorLanguage"
        >{{ errorLanguage.toUpperCase() }}</BaseButton
    >
</template>
