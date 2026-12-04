<script setup lang="ts">
import { Check, CircleAlert, Info, TriangleAlert, X } from '@lucide/vue';
import {
    ToastClose,
    ToastDescription,
    ToastProvider,
    ToastRoot,
    ToastTitle,
    ToastViewport,
} from 'reka-ui';
import { useToast } from '../../composables/useToast';

const { entries, dismiss } = useToast();
const icons = { success: Check, warning: TriangleAlert, error: CircleAlert, info: Info };
</script>

<template>
    <ToastProvider label="Уведомление" :duration="5200" swipe-direction="right">
        <ToastRoot
            v-for="entry in entries"
            :key="entry.id"
            :open="true"
            :duration="entry.kind === 'error' ? 8000 : undefined"
            :class="['toast', 'toast--' + entry.kind]"
            @update:open="!$event && dismiss(entry.id)"
        >
            <span class="toast-symbol" aria-hidden="true"
                ><component :is="icons[entry.kind]" :size="18"
            /></span>
            <div class="toast-content">
                <ToastTitle class="toast-title">{{ entry.title }}</ToastTitle>
                <ToastDescription v-if="entry.description" class="toast-description">{{
                    entry.description
                }}</ToastDescription>
            </div>
            <ToastClose class="toast-close" aria-label="Закрыть уведомление"
                ><X :size="17" aria-hidden="true"
            /></ToastClose>
        </ToastRoot>
        <ToastViewport class="toast-viewport" label="Уведомления ({hotkey})" />
    </ToastProvider>
</template>
