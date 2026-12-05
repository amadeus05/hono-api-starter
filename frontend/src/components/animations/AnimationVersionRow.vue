<script setup lang="ts">
import { ref } from 'vue';
import { Check, Download, ExternalLink, Play } from '@lucide/vue';
import type { AnimationVersion } from '../../models/Animation.model';
import { fileSize } from '../../format/fileSize';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';

defineProps<{
    version: AnimationVersion;
    animationLabel: string;
    featured?: boolean;
    pendingId?: number;
}>();
const emit = defineEmits<{ select: [id: number] }>();
const open = ref(false);
const run = ref(0);
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

function dateLabel(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}
</script>

<template>
    <div class="animation-version">
        <div class="animation-version-info">
            <div class="animation-version-title">
                <strong>v{{ version.number }}</strong>
                <span v-if="version.current" class="animation-version-badge is-current"
                    >Текущая</span
                >
                <span v-else-if="featured" class="animation-version-badge">Последняя</span>
            </div>
            <p class="animation-file-name" :title="version.name">{{ version.name }}</p>
            <p class="animation-version-meta">
                <time :datetime="version.createdAt">{{ dateLabel(version.createdAt) }}</time>
                <span>{{ fileSize(version.size) }}</span>
            </p>
            <p v-if="version.note" class="animation-version-note">{{ version.note }}</p>
        </div>
        <div class="animation-version-actions">
            <AppDialog
                v-model="open"
                :title="animationLabel + ' · v' + version.number"
                :description="version.name"
                size="wide"
            >
                <template #trigger>
                    <BaseButton
                        :variant="featured ? 'primary' : 'secondary'"
                        size="sm"
                        :aria-label="'Запустить v' + version.number"
                    >
                        <template #leading><Play /></template>Запустить
                    </BaseButton>
                </template>
                <iframe
                    :key="run"
                    class="animation-preview"
                    title="Предпросмотр анимации"
                    sandbox="allow-scripts"
                    referrerpolicy="no-referrer"
                    :src="version.url"
                />
                <template #footer>
                    <BaseButton variant="secondary" @click="run++">Запустить заново</BaseButton>
                    <BaseButton @click="open = false">Готово</BaseButton>
                </template>
            </AppDialog>
            <BaseButton
                variant="ghost"
                size="sm"
                icon-only
                :href="version.url"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="'Открыть v' + version.number + ' в новой вкладке'"
                title="Открыть в новой вкладке"
            >
                <template #leading><ExternalLink /></template>
            </BaseButton>
            <BaseButton
                v-if="!version.current"
                variant="secondary"
                size="sm"
                :loading="pendingId === version.id"
                :disabled="pendingId !== undefined"
                :aria-label="'Сделать v' + version.number + ' текущей'"
                @click="emit('select', version.id)"
            >
                <template #leading><Check /></template>Сделать текущей
            </BaseButton>
            <BaseButton
                variant="ghost"
                size="sm"
                icon-only
                :href="version.downloadUrl"
                :download="version.name"
                :aria-label="'Скачать v' + version.number"
                title="Скачать HTML"
                referrerpolicy="no-referrer"
            >
                <template #leading><Download /></template>
            </BaseButton>
        </div>
    </div>
</template>
