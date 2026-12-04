<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { ArrowRight, Clapperboard, Inbox, LayoutGrid, Plus, Sparkles } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { summarizeIdeas } from '../api/ideasApi';
import { withPageLoading } from '../composables/usePageLoader';
import { useSession } from '../composables/useSession';
import { stages, type IdeaStatusCount } from '../models/Idea.model';
import { Routes } from '../router/routes';
import BaseButton from '../components/ui/BaseButton.vue';
import NewIdeaDialog from '../components/ideas/NewIdeaDialog.vue';

const create = defineModel<boolean>('create', { required: true });
const emit = defineEmits<{ newIdea: [] }>();
const { profile } = useSession();
const summary = shallowRef<IdeaStatusCount[]>();
const loading = ref(true);
const failed = ref(false);
const formatter = new Intl.NumberFormat('ru-RU');
const cards = [
    { key: 'total', label: 'Всего идей', icon: LayoutGrid },
    { key: 'inbox', label: stages.inbox, icon: Inbox },
    { key: 'producing', label: stages.producing, icon: Clapperboard },
    { key: 'published', label: stages.published, icon: Sparkles },
] as const;
const stats = computed(() =>
    cards.map((card) => ({
        ...card,
        count:
            card.key === 'total'
                ? (summary.value?.reduce((total, { count }) => total + count, 0) ?? 0)
                : (summary.value?.find(({ status }) => status === card.key)?.count ?? 0),
    })),
);
let active: AbortController | undefined;

async function load() {
    active?.abort();
    const request = new AbortController();
    active = request;
    loading.value = true;
    failed.value = false;
    try {
        const data = await withPageLoading(() => summarizeIdeas(request.signal));
        if (!request.signal.aborted) summary.value = data;
    } catch {
        if (!request.signal.aborted) failed.value = true;
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
}

onScopeDispose(() => active?.abort());
void load();
</script>

<template>
    <div class="studio-page dashboard-page">
        <header class="dashboard-header">
            <h1 class="page-title">Аналитика</h1>
            <BaseButton :to="{ name: Routes.library }" variant="secondary">
                Все идеи<template #trailing><ArrowRight /></template>
            </BaseButton>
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

        <section aria-label="Сводка по идеям" :aria-busy="loading">
            <div v-if="failed" class="dashboard-summary-error studio-surface">
                <p role="alert">Не удалось загрузить сводку.</p>
                <BaseButton size="sm" variant="secondary" @click="load">Повторить</BaseButton>
            </div>
            <div v-else class="dashboard-stats">
                <RouterLink
                    v-for="card in stats"
                    :key="card.key"
                    :to="{
                        name: Routes.library,
                        query: card.key === 'total' ? {} : { status: card.key },
                    }"
                    class="studio-surface dashboard-stat"
                    :data-stat="card.key"
                >
                    <span class="dashboard-stat-icon">
                        <component :is="card.icon" :size="18" aria-hidden="true" />
                    </span>
                    <ArrowRight class="dashboard-stat-arrow" :size="16" aria-hidden="true" />
                    <span class="dashboard-stat-label">{{ card.label }}</span>
                    <strong class="dashboard-stat-value">
                        {{ summary ? formatter.format(card.count) : '—' }}
                    </strong>
                </RouterLink>
            </div>
        </section>

        <NewIdeaDialog v-if="profile" v-model="create" @created="load" />
    </div>
</template>
