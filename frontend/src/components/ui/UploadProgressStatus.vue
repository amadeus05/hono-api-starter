<script setup lang="ts">
import { computed } from 'vue';
import { fileSize } from '../../format/fileSize';
import BaseProgress from './BaseProgress.vue';

const props = defineProps<{
    loaded: number;
    total: number;
    sent: boolean;
    label: string;
    savingLabel?: string;
}>();
const progress = computed(() =>
    props.sent ? 100 : Math.min(99, Math.floor((100 * props.loaded) / (props.total || 1))),
);
</script>

<template>
    <div class="upload-status">
        <div class="upload-status-line">
            <span role="status">{{
                sent ? savingLabel || 'Сохраняем файл…' : 'Загружаем файл…'
            }}</span>
            <span aria-hidden="true">{{ progress }}%</span>
        </div>
        <BaseProgress :value="progress" :aria-label="label" />
        <small class="muted-text">{{ fileSize(loaded) }} из {{ fileSize(total) }}</small>
    </div>
</template>

<style scoped>
.upload-status {
    display: grid;
    gap: 6px;
}
.upload-status-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 7px;
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
}
</style>
