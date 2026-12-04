<script setup lang="ts">
import { computed } from 'vue';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import type { PaginationMeta } from '../../api/pagination';
import BaseButton from './BaseButton.vue';
import BaseSelect from './BaseSelect.vue';

const props = defineProps<{ meta: PaginationMeta; sizes: readonly number[]; disabled?: boolean }>();
const emit = defineEmits<{ page: [page: number]; size: [size: number] }>();

const first = computed(() =>
    props.meta.total ? (props.meta.page - 1) * props.meta.perPage + 1 : 0,
);
const last = computed(() => Math.min(props.meta.total, props.meta.page * props.meta.perPage));
const sizeOptions = computed(() =>
    props.sizes.map((size) => ({ value: String(size), label: String(size) })),
);
const pages = computed(() => {
    const from = Math.max(1, Math.min(props.meta.page - 2, props.meta.lastPage - 4));
    const to = Math.min(props.meta.lastPage, from + 4);
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);
});
</script>

<template>
    <div class="pagination">
        <span class="page-count"
            >{{ 'Показано ' }}<strong>{{ first }}–{{ last }}</strong
            >{{ ' из ' }}<strong>{{ meta.total }}</strong></span
        >
        <div class="pagination-controls">
            <div class="page-size">
                <span>На странице</span>
                <BaseSelect
                    :model-value="String(meta.perPage)"
                    :options="sizeOptions"
                    :disabled="disabled"
                    aria-label="Записей на странице"
                    size="sm"
                    @update:model-value="emit('size', Number($event))"
                />
            </div>
            <nav v-if="meta.lastPage > 1" class="page-buttons" aria-label="Страницы списка">
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    aria-label="Предыдущая страница"
                    :disabled="disabled || meta.page <= 1"
                    @click="emit('page', meta.page - 1)"
                >
                    <template #leading><ChevronLeft /></template>
                </BaseButton>
                <BaseButton
                    v-for="page in pages"
                    :key="page"
                    variant="ghost"
                    size="sm"
                    class="page-number"
                    :aria-current="meta.page === page ? 'page' : undefined"
                    :aria-label="'Страница ' + page"
                    :disabled="disabled"
                    @click="emit('page', page)"
                    >{{ page }}</BaseButton
                >
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    aria-label="Следующая страница"
                    :disabled="disabled || meta.page >= meta.lastPage"
                    @click="emit('page', meta.page + 1)"
                >
                    <template #leading><ChevronRight /></template>
                </BaseButton>
            </nav>
        </div>
    </div>
</template>
