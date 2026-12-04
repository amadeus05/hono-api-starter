<script setup lang="ts">
import { Inbox } from '@lucide/vue';

defineProps<{ title: string; description?: string }>();
</script>

<template>
    <div class="empty-state">
        <div class="empty-icon">
            <slot name="icon"><Inbox :size="22" /></slot>
        </div>
        <h2>{{ title }}</h2>
        <p v-if="description">{{ description }}</p>
        <div v-if="$slots.default" class="empty-actions"><slot /></div>
    </div>
</template>
