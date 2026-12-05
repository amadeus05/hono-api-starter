<script setup lang="ts">
import { ref, type ComponentPublicInstance } from 'vue';
import {
    TooltipArrow,
    TooltipContent,
    TooltipPortal,
    TooltipProvider,
    TooltipRoot,
    TooltipTrigger,
} from 'reka-ui';

const props = defineProps<{ text: string; overflowSelector?: string }>();
const trigger = ref<ComponentPublicInstance>();
const open = ref(false);

function updateOpen(next: boolean) {
    const element = trigger.value?.$el;
    const label = props.overflowSelector ? element?.querySelector(props.overflowSelector) : element;
    open.value = next && label instanceof HTMLElement && label.scrollWidth > label.clientWidth;
}
</script>

<template>
    <TooltipProvider :delay-duration="350">
        <TooltipRoot :open="open" @update:open="updateOpen">
            <TooltipTrigger ref="trigger" as-child><slot /></TooltipTrigger>
            <TooltipPortal>
                <TooltipContent class="studio-tooltip" :side-offset="8" :collision-padding="12">
                    {{ text }}
                    <TooltipArrow class="studio-tooltip-arrow" :width="10" :height="5" />
                </TooltipContent>
            </TooltipPortal>
        </TooltipRoot>
    </TooltipProvider>
</template>

<style>
.studio-tooltip {
    --tooltip-border: var(--ring);
    z-index: var(--z-floating);
    max-width: min(320px, var(--reka-tooltip-content-available-width, calc(100vw - 24px)));
    padding: 8px 12px;
    border: 1px solid var(--tooltip-border);
    border-radius: var(--control-radius);
    background: var(--surface);
    color: var(--ink);
    box-shadow: var(--floating-shadow);
    font-size: 13px;
    line-height: 1.45;
    overflow-wrap: anywhere;
}
.studio-tooltip-arrow {
    fill: var(--tooltip-border);
}
</style>
