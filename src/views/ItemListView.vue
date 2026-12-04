<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { ArrowDownUp, ArrowUpRight, FileText, Plus, Search, TriangleAlert } from '@lucide/vue';
import { itemsApi } from '../api/itemsApi';
import { useResourceList } from '../composables/useResourceList';
import { itemStatuses, type ItemQuery, type ItemStatus } from '../models/Item.model';
import { Routes } from '../router/routes';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseSelect from '../components/ui/BaseSelect.vue';
import BasePagination from '../components/ui/BasePagination.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import ItemStatusBadge from '../components/items/ItemStatus.vue';

const route = useRoute();
const router = useRouter();
const statusFilters: { value?: ItemStatus; label: string }[] = [
    { label: 'Все записи' }, { value: 'active', label: 'Активные' },
    { value: 'draft', label: 'Черновики' }, { value: 'archived', label: 'Архив' },
];
const sorts = [{ value: 'recent', label: 'По обновлению' }, { value: 'title', label: 'По названию' }];
const pageSizes = [6, 12, 24];
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });

const query = computed<ItemQuery>(() => {
    const page = Number(route.query.page);
    const size = Number(route.query.size);
    const status = itemStatuses.find((value) => value === route.query.status);
    return {
        page: Number.isSafeInteger(page) && page > 0 ? page : 1,
        perPage: pageSizes.includes(size) ? size : 6,
        search: typeof route.query.search === 'string' ? route.query.search : '',
        status,
        sort: route.query.sort === 'title' ? 'title' : 'recent',
    };
});
const search = ref(query.value.search ?? '');
const hasFilters = computed(() => Boolean(query.value.search || query.value.status));
let searchTimer: ReturnType<typeof setTimeout> | undefined;

function navigate(patch: LocationQueryRaw, replace = false) {
    return router[replace ? 'replace' : 'push']({ name: Routes.items, query: { ...route.query, ...patch } });
}

const { data, loading, error, reload } = useResourceList(
    itemsApi.index, query, (page) => navigate({ page: page === 1 ? undefined : page }, true),
);

watch(() => query.value.search, (value) => {
    clearTimeout(searchTimer);
    search.value = value || '';
});
onScopeDispose(() => clearTimeout(searchTimer));

function applyFilters(patch: LocationQueryRaw, replace = false) {
    clearTimeout(searchTimer);
    void navigate({ search: search.value.trim() || undefined, ...patch, page: undefined }, replace);
}

function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applyFilters({}, true), 230);
}

function resetFilters() {
    search.value = '';
    applyFilters({ status: undefined });
}

function dateLabel(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date).replace(/ г\.$/, '');
}
</script>

<template>
    <div class="page list-page">
        <header class="page-heading">
            <div>
                <h1>Каталог записей</h1>
                <p>Организуйте рабочие материалы по категориям и статусам.</p>
            </div>
            <BaseButton size="lg" :to="{ name: Routes.createItem, query: route.query }">
                <template #leading><Plus /></template>Новая запись
            </BaseButton>
        </header>

        <section class="surface list-surface" aria-label="Каталог" :aria-busy="loading">
            <div class="list-toolbar">
                <div class="filter-tabs" role="group" aria-label="Фильтр по статусу">
                    <button v-for="filter in statusFilters" :key="filter.label" type="button"
                        :aria-pressed="query.status === filter.value" @click="applyFilters({ status: filter.value })">
                        {{ filter.label }}
                    </button>
                </div>
                <div class="list-actions">
                    <div class="search-field">
                        <Search :size="17" aria-hidden="true" />
                        <input v-model="search" class="control" type="search" aria-label="Поиск записей"
                            placeholder="Поиск записей" @input="scheduleSearch" @keydown.enter.prevent="applyFilters({})" />
                    </div>
                    <div class="sort-select">
                        <ArrowDownUp :size="16" aria-hidden="true" />
                        <BaseSelect :model-value="query.sort || 'recent'" :options="sorts" aria-label="Сортировка записей"
                            @update:model-value="applyFilters({ sort: $event === 'recent' ? undefined : $event })" />
                    </div>
                </div>
            </div>

            <div v-if="loading" class="list-skeleton" aria-hidden="true">
                <div v-for="index in Math.min(query.perPage, 6)" :key="index"><span /><span /><span /></div>
            </div>
            <EmptyState v-else-if="error" title="Не удалось загрузить записи" :description="error">
                <template #icon><TriangleAlert :size="22" /></template>
                <BaseButton variant="secondary" @click="reload">Повторить загрузку</BaseButton>
            </EmptyState>
            <EmptyState v-else-if="!data?.data.length" :title="hasFilters ? 'Записи не найдены' : 'Пока нет записей'"
                :description="hasFilters ? 'Измените запрос или сбросьте фильтры.' : 'Создайте первую запись для своего каталога.'">
                <BaseButton v-if="hasFilters" variant="secondary" @click="resetFilters">Сбросить фильтры</BaseButton>
                <BaseButton v-else :to="{ name: Routes.createItem }">Создать запись</BaseButton>
            </EmptyState>
            <div v-else class="table-wrap">
                <table class="items-table">
                    <thead>
                        <tr><th scope="col">Название</th><th scope="col">Категория</th><th scope="col">Статус</th><th scope="col">Обновлено</th></tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in data.data" :key="item.id">
                            <td>
                                <RouterLink :to="{ name: Routes.editItem, params: { id: item.id }, query: route.query }" class="item-link">
                                    <span class="item-icon" :data-category="item.category"><FileText :size="18" aria-hidden="true" /></span>
                                    <span class="item-name">
                                        <strong>{{ item.title }}</strong>
                                        <small v-if="item.description">{{ item.description }}</small>
                                    </span>
                                    <ArrowUpRight class="item-arrow" :size="15" aria-hidden="true" />
                                </RouterLink>
                            </td>
                            <td class="item-category">{{ item.category }}</td>
                            <td class="item-state"><ItemStatusBadge :status="item.status" /></td>
                            <td class="item-date"><time :datetime="item.updatedAt">{{ dateLabel(item.updatedAt) }}</time></td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <BasePagination v-if="data && !error" :meta="data.meta" :sizes="pageSizes" :disabled="loading"
                @page="navigate({ page: $event === 1 ? undefined : $event })"
                @size="applyFilters({ size: $event === 6 ? undefined : $event })" />
        </section>
    </div>
</template>
