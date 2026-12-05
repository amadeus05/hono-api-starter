<script setup lang="ts">
import {
    TooltipArrow,
    TooltipContent,
    TooltipPortal,
    TooltipProvider,
    TooltipRoot,
    TooltipTrigger,
} from 'reka-ui';

defineProps<{ text: string }>();
</script>

<template>
    <TooltipProvider :delay-duration="350">
        <TooltipRoot>
            <TooltipTrigger as-child><slot /></TooltipTrigger>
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
