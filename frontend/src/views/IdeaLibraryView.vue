<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { ArrowDownUp, LayoutGrid, List, Plus, Sparkles, TriangleAlert } from '@lucide/vue';
import type { LocationQueryRaw } from 'vue-router';
import { listIdeas } from '../api/ideasApi';
import { pageSizes, useLibraryLocation } from '../composables/useLibraryLocation';
import { useResourceList } from '../composables/useResourceList';
import { useSession } from '../composables/useSession';
import { stageOptions, stages, sortOptions } from '../models/Idea.model';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseSearchField from '../components/ui/BaseSearchField.vue';
import BaseSelect from '../components/ui/BaseSelect.vue';
import BasePagination from '../components/ui/BasePagination.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import IdeaCard from '../components/ideas/IdeaCard.vue';
import IdeaMetadataFilters from '../components/ideas/IdeaMetadataFilters.vue';
import NewIdeaDialog from '../components/ideas/NewIdeaDialog.vue';

const create = defineModel<boolean>('create', { required: true });
const emit = defineEmits<{ newIdea: [] }>();
const { profile } = useSession();
const { query, view, navigate, ideaRoute } = useLibraryLocation();
const { data, loading, error, reload } = useResourceList(listIdeas, query, (page) =>
    navigate({ page: page === 1 ? undefined : page }, true),
);

const search = ref(query.value.search || '');
const title = computed(() =>
    query.value.search
        ? 'Результаты поиска'
        : query.value.status
          ? stages[query.value.status]
          : 'Все идеи',
);
const filtering = computed(() =>
    Boolean(query.value.search || query.value.status || query.value.tagId || query.value.fieldId),
);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

watch(
    () => query.value.search,
    (value) => {
        clearTimeout(searchTimer);
        search.value = value || '';
    },
);
onScopeDispose(() => clearTimeout(searchTimer));

function filter(patch: LocationQueryRaw, replace = false) {
    clearTimeout(searchTimer);
    return navigate(
        { search: search.value.trim() || undefined, ...patch, page: undefined },
        replace,
    );
}

function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        void filter({}, true);
    }, 250);
}

function clearFilters() {
    search.value = '';
    return filter({
        status: undefined,
        tagId: undefined,
        tagScope: undefined,
        fieldId: undefined,
        fieldScope: undefined,
        fieldValue: undefined,
        fieldMin: undefined,
        fieldMax: undefined,
    });
}

async function created() {
    await reload();
}
</script>

<template>
    <div class="studio-page">
        <header class="library-header">
            <div>
                <h1 class="page-title">Библиотека идей</h1>
                <p class="page-subtitle">От первого «а что, если» до готового мультфильма.</p>
            </div>
            <BaseButton size="lg" @click="emit('newIdea')"
                ><template #leading><Plus /></template>Новая идея</BaseButton
            >
        </header>

        <section class="studio-hero" aria-labelledby="hero-title">
            <img :src="'/workspace/hero.webp'" alt="" fetchpriority="high" />
            <div class="hero-content">
                <div class="hero-name">
                    <Sparkles :size="16" aria-hidden="true" />WHAT IF STUDIO
                </div>
                <h2 id="hero-title">А что, если…</h2>
                <p>Запиши мысль, пока она не улетела.</p>
                <BaseButton variant="secondary" class="hero-button" @click="emit('newIdea')">
                    <template #leading><Plus /></template>Записать идею
                </BaseButton>
            </div>
        </section>

        <section class="idea-library" aria-labelledby="library-title" :aria-busy="loading">
            <header class="library-toolbar">
                <div class="library-title">
                    <h2 id="library-title" class="panel-title">{{ title }}</h2>
                    <span v-if="data && !error" class="library-count" aria-label="Всего идей">{{
                        data.meta.total
                    }}</span>
                </div>
                <div class="library-controls">
                    <div class="library-search">
                        <BaseSearchField
                            :value="search"
                            aria-label="Поиск идей"
                            maxlength="100"
                            placeholder="Поиск идей"
                            @input="
                                search = ($event.target as HTMLInputElement).value;
                                scheduleSearch();
                            "
                            @keydown.enter.prevent="filter({})"
                        />
                    </div>
                    <IdeaMetadataFilters :query="query" @apply="filter" />
                    <div class="library-sort">
                        <BaseSelect
                            :model-value="query.sort_by"
                            :options="sortOptions"
                            aria-label="Сортировка"
                            @update:model-value="
                                filter({ sort: $event === 'updatedAt' ? undefined : $event })
                            "
                        >
                            <template #leading
                                ><ArrowDownUp :size="16" aria-hidden="true"
                            /></template>
                        </BaseSelect>
                    </div>
                    <div class="library-view-switch" role="group" aria-label="Вид библиотеки">
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            aria-label="Плитка"
                            :aria-pressed="view === 'grid'"
                            @click="navigate({ layout: undefined }, true)"
                            ><template #leading><LayoutGrid /></template
                        ></BaseButton>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            aria-label="Список"
                            :aria-pressed="view === 'list'"
                            @click="navigate({ layout: 'list' }, true)"
                            ><template #leading><List /></template
                        ></BaseButton>
                    </div>
                </div>
            </header>
            <div class="library-tabs" role="group" aria-label="Фильтр по этапу">
                <BaseButton
                    variant="ghost"
                    size="sm"
                    :aria-pressed="!query.status"
                    @click="filter({ status: undefined })"
                    >Все идеи</BaseButton
                >
                <BaseButton
                    v-for="stage in stageOptions"
                    :key="stage.value"
                    variant="ghost"
                    size="sm"
                    :aria-pressed="query.status === stage.value"
                    @click="filter({ status: stage.value })"
                    >{{ stage.label }}</BaseButton
                >
            </div>

            <div v-if="loading" :class="['idea-grid', 'idea-grid--' + view]" aria-hidden="true">
                <div
                    v-for="index in view === 'grid' ? 3 : 2"
                    :key="index"
                    class="studio-surface idea-skeleton"
                >
                    <i /><i /><i />
                </div>
            </div>
            <EmptyState
                v-else-if="error"
                class="studio-surface"
                title="Не удалось загрузить идеи"
                :description="error"
            >
                <template #icon><TriangleAlert :size="22" /></template>
                <BaseButton variant="secondary" @click="reload">Повторить загрузку</BaseButton>
            </EmptyState>
            <EmptyState
                v-else-if="!data?.data.length"
                class="studio-surface"
                :title="filtering ? 'Идеи не найдены' : 'Пока нет идей'"
                :description="
                    filtering
                        ? 'Попробуй изменить запрос или сбросить фильтры.'
                        : 'Добавь первую задумку в свою библиотеку.'
                "
            >
                <BaseButton v-if="filtering" variant="secondary" @click="clearFilters"
                    >Сбросить фильтры</BaseButton
                >
                <BaseButton v-else @click="emit('newIdea')">Создать идею</BaseButton>
            </EmptyState>
            <div v-else :class="['idea-grid', 'idea-grid--' + view]">
                <IdeaCard
                    v-for="idea in data.data"
                    :key="idea.id"
                    :idea="idea"
                    :to="ideaRoute(idea.id, !profile, idea.matchedScript?.id)"
                />
            </div>

            <BasePagination
                v-if="data && !error"
                :meta="data.meta"
                :sizes="pageSizes"
                :disabled="loading"
                @page="navigate({ page: $event === 1 ? undefined : $event })"
                @size="filter({ size: $event === 15 ? undefined : $event })"
            />
        </section>
        <NewIdeaDialog v-if="profile" v-model="create" @created="created" />
    </div>
</template>
