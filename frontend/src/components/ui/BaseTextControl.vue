<script setup lang="ts">
defineProps<{ multiline?: boolean; variant?: 'editor' }>();
</script>

<template>
    <component
        :is="multiline ? 'textarea' : 'input'"
        class="control"
        :class="{ textarea: multiline, 'control--editor': variant === 'editor' }"
    />
</template>
