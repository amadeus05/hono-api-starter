<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue';
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

const props = withDefaults(
    defineProps<{
        variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'navigation' | 'dashed';
        size?: 'sm' | 'md' | 'lg';
        type?: 'button' | 'submit';
        disabled?: boolean;
        loading?: boolean;
        block?: boolean;
        iconOnly?: boolean;
        to?: RouteLocationRaw;
        href?: string;
    }>(),
    { variant: 'primary', size: 'md', type: 'button' },
);
const target = computed(() => {
    if (!props.disabled && !props.loading) {
        if (props.to) return { component: RouterLink, attributes: { to: props.to } };
        if (props.href) return { component: 'a', attributes: { href: props.href } };
    }
    return {
        component: 'button',
        attributes: { type: props.type, disabled: props.disabled || props.loading },
    };
});
</script>

<template>
    <component
        :is="target.component"
        v-bind="target.attributes"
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
