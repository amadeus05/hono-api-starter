<script setup lang="ts">
import { Check, ChevronDown, ChevronUp } from '@lucide/vue';
import { ref } from 'vue';
import {
    SelectContent,
    SelectIcon,
    SelectItem,
    SelectItemIndicator,
    SelectItemText,
    SelectPortal,
    SelectRoot,
    SelectScrollDownButton,
    SelectScrollUpButton,
    SelectTrigger,
    SelectValue,
    SelectViewport,
} from 'reka-ui';

defineOptions({ inheritAttrs: false });
const model = defineModel<string>({ required: true });
const props = withDefaults(
    defineProps<{
        options: readonly { value: string; label: string }[];
        placeholder?: string;
        disabled?: boolean;
        size?: 'sm' | 'md';
        portalTarget?: HTMLElement;
    }>(),
    { placeholder: 'Выберите значение', size: 'md' },
);
const open = ref(false);

function closeInNativeDialog(event: KeyboardEvent) {
    if (!props.portalTarget?.closest('dialog')) return;
    event.preventDefault();
    open.value = false;
}
</script>

<template>
    <SelectRoot v-model="model" v-model:open="open" :disabled="disabled">
        <SelectTrigger
            v-bind="$attrs"
            :class="['control', 'select-trigger', 'select-trigger--' + size]"
        >
            <span class="select-label">
                <slot name="leading" />
                <SelectValue :placeholder="placeholder" class="select-value" />
            </span>
            <SelectIcon as-child
                ><ChevronDown class="select-chevron" aria-hidden="true"
            /></SelectIcon>
        </SelectTrigger>
        <SelectPortal :to="portalTarget">
            <SelectContent
                class="select-menu"
                position="popper"
                :side-offset="6"
                :collision-padding="12"
                @escape-key-down="closeInNativeDialog"
            >
                <SelectScrollUpButton class="select-scroll"
                    ><ChevronUp :size="15"
                /></SelectScrollUpButton>
                <SelectViewport class="select-viewport">
                    <SelectItem
                        v-for="option in options"
                        :key="option.value"
                        :value="option.value"
                        class="select-option"
                    >
                        <SelectItemText>{{ option.label }}</SelectItemText>
                        <SelectItemIndicator
                            ><Check :size="15" aria-hidden="true"
                        /></SelectItemIndicator>
                    </SelectItem>
                </SelectViewport>
                <SelectScrollDownButton class="select-scroll"
                    ><ChevronDown :size="15"
                /></SelectScrollDownButton>
            </SelectContent>
        </SelectPortal>
    </SelectRoot>
</template>
