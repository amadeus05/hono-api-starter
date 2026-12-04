<script setup lang="ts">
defineProps<{ value?: number }>();
</script>

<template>
    <progress class="control-progress" max="100" :value="value" />
</template>

<style scoped>
.control-progress {
    display: block;
    appearance: none;
    width: 100%;
    height: 6px;
    overflow: hidden;
    border: 0;
    border-radius: 99px;
    background: var(--accent-soft);
    accent-color: var(--accent);
}
.control-progress::-webkit-progress-bar {
    border-radius: inherit;
    background: var(--accent-soft);
}
.control-progress::-webkit-progress-value {
    border-radius: inherit;
    background: var(--accent);
}
.control-progress::-moz-progress-bar {
    border-radius: inherit;
    background: var(--accent);
}
</style>
