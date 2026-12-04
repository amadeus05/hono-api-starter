<script setup lang="ts">
import { Search } from '@lucide/vue';
import BaseTextControl from './BaseTextControl.vue';

defineOptions({ inheritAttrs: false });
defineProps<{ shortcut?: string; wrapperClass?: string }>();
</script>

<template>
    <div :class="['search-control', wrapperClass, { 'search-control--shortcut': shortcut }]">
        <Search class="search-control-icon" :size="17" aria-hidden="true" />
        <BaseTextControl v-bind="$attrs" type="search" />
        <kbd v-if="shortcut" class="search-control-shortcut" aria-hidden="true">{{ shortcut }}</kbd>
    </div>
</template>
