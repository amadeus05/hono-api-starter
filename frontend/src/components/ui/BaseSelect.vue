<script setup lang="ts">
import { Check, ChevronDown, ChevronUp } from '@lucide/vue';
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
withDefaults(
    defineProps<{
        options: readonly { value: string; label: string }[];
        placeholder?: string;
        disabled?: boolean;
        size?: 'sm' | 'md';
    }>(),
    { placeholder: 'Выберите значение', size: 'md' },
);
</script>

<template>
    <SelectRoot v-model="model" :disabled="disabled">
        <SelectTrigger
            v-bind="$attrs"
            :class="['control', 'select-trigger', 'select-trigger--' + size]"
        >
            <SelectValue :placeholder="placeholder" class="select-value" />
            <SelectIcon as-child
                ><ChevronDown class="select-chevron" aria-hidden="true"
            /></SelectIcon>
        </SelectTrigger>
        <SelectPortal>
            <SelectContent
                class="select-menu"
                position="popper"
                :side-offset="6"
                :collision-padding="12"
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
