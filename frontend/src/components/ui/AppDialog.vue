<script setup lang="ts">
import {
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogOverlay,
    DialogPortal,
    DialogRoot,
    DialogTitle,
    DialogTrigger,
} from 'reka-ui';
import { X } from '@lucide/vue';
import { inject, provide } from 'vue';
import BaseButton from './BaseButton.vue';
import ErrorLanguageButton from './ErrorLanguageButton.vue';

const open = defineModel<boolean>({ required: true });
const depth = inject('studio-dialog-depth', 0);
provide('studio-dialog-depth', depth + 1);
const layer = { '--dialog-depth': depth };
withDefaults(
    defineProps<{
        title: string;
        description: string;
        side?: 'center' | 'left' | 'right';
        size?: 'wide';
        busy?: boolean;
        errorLanguage?: boolean;
    }>(),
    { side: 'center' },
);

function updateOpen(value: boolean) {
    open.value = value;
}
</script>

<template>
    <DialogRoot :open="open" @update:open="!busy && updateOpen($event)">
        <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger" /></DialogTrigger>
        <DialogPortal>
            <DialogOverlay class="dialog-overlay" :style="layer" />
            <DialogContent
                :class="['dialog', 'dialog--' + side, { 'dialog--wide': size === 'wide' }]"
                :style="layer"
            >
                <header class="dialog-head">
                    <div>
                        <DialogTitle class="dialog-title">{{ title }}</DialogTitle>
                        <DialogDescription class="dialog-description">{{
                            description
                        }}</DialogDescription>
                    </div>
                    <div class="dialog-head-actions">
                        <ErrorLanguageButton v-if="errorLanguage" />
                        <DialogClose as-child>
                            <BaseButton
                                variant="ghost"
                                size="sm"
                                icon-only
                                aria-label="Закрыть"
                                :disabled="busy"
                            >
                                <template #leading><X /></template>
                            </BaseButton>
                        </DialogClose>
                    </div>
                </header>
                <div v-if="$slots.default" class="dialog-body"><slot /></div>
                <footer v-if="$slots.footer" class="dialog-actions">
                    <slot name="footer" />
                </footer>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>
