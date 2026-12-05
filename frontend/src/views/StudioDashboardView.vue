<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { ArrowRight, Plus, Sparkles } from '@lucide/vue';
import { RouterLink } from 'vue-router';
import { summarizeIdeas } from '../api/ideasApi';
import { withPageLoading } from '../composables/usePageLoader';
import { useSession } from '../composables/useSession';
import { stageOptions, type IdeaStatusCount } from '../models/Idea.model';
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
const counts = computed(() => new Map(summary.value?.map(({ status, count }) => [status, count])));
const total = computed(() => summary.value?.reduce((sum, { count }) => sum + count, 0) ?? 0);
const breakdown = computed(() =>
    stageOptions.map((stage) => ({
        ...stage,
        count: counts.value.get(stage.value) ?? 0,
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

            <section class="dashboard-summary" aria-label="Сводка по идеям" :aria-busy="loading">
                <div v-if="failed" class="dashboard-summary-error">
                    <p role="alert">Не удалось загрузить сводку.</p>
                    <BaseButton size="sm" variant="secondary" @click="load">Повторить</BaseButton>
                </div>
                <template v-else>
                    <div class="dashboard-total">
                        <strong>{{ summary ? formatter.format(total) : '—' }}</strong>
                        <span>Всего идей</span>
                    </div>
                    <div class="dashboard-stage-track" aria-hidden="true">
                        <span v-for="stage in breakdown" :key="stage.value" :data-stage="stage.value" :style="{ flexGrow: stage.count }" />
                    </div>
                    <ul class="dashboard-stage-list" aria-label="Идеи по этапам">
                        <li v-for="stage in breakdown" :key="stage.value" :data-stage="stage.value">
                            <RouterLink :to="{ name: Routes.library, query: { status: stage.value } }">
                                <span>{{ stage.label }}</span>
                                <strong>{{ summary ? formatter.format(stage.count) : '—' }}</strong>
                            </RouterLink>
                        </li>
                    </ul>
                </template>
            </section>
        </section>

        <NewIdeaDialog v-if="profile" v-model="create" @created="load" />
    </div>
</template>
