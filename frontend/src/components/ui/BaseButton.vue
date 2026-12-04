<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

withDefaults(
    defineProps<{
        variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
        size?: 'sm' | 'md' | 'lg';
        type?: 'button' | 'submit';
        disabled?: boolean;
        loading?: boolean;
        block?: boolean;
        iconOnly?: boolean;
        to?: RouteLocationRaw;
    }>(),
    { variant: 'primary', size: 'md', type: 'button' },
);
</script>

<template>
    <component
        :is="to && !disabled && !loading ? RouterLink : 'button'"
        :to="to && !disabled && !loading ? to : undefined"
        :type="to && !disabled && !loading ? undefined : type"
        :disabled="!to || disabled || loading ? disabled || loading : undefined"
        :aria-busy="loading || undefined"
        :class="[
            'button',
            'button--' + variant,
            'button--' + size,
            { 'is-block': block, 'is-icon': iconOnly },
        ]"
    >
        <span v-if="$slots.leading || loading" class="button-icon" aria-hidden="true">
            <LoaderCircle v-if="loading" class="spin" />
            <slot v-else name="leading" />
        </span>
        <span v-if="$slots.default" class="button-label"><slot /></span>
        <span v-if="$slots.trailing" class="button-icon" aria-hidden="true"
            ><slot name="trailing"
        /></span>
    </component>
</template>
