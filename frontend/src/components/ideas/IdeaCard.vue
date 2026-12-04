<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight, Clock3, Lightbulb, Pencil } from '@lucide/vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { stages, type Idea } from '../../models/Idea.model';

const props = defineProps<{ idea: Idea; to: RouteLocationRaw; layout: 'grid' | 'list' }>();
const visibleTags = computed(() =>
    (props.idea.tags ?? []).slice(0, props.layout === 'list' ? 2 : 3),
);
const hiddenTags = computed(() => (props.idea.tags?.length ?? 0) - visibleTags.value.length);
const formatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });

function dateLabel(iso: string) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '—' : formatter.format(date).replace('.', '');
}
</script>

<template>
    <RouterLink
        class="studio-surface idea-card"
        :to="to"
        :aria-label="
            idea.matchedScript
                ? `${idea.workingTitle}. Сценарий «${idea.matchedScript.label}»`
                : idea.workingTitle
        "
    >
        <div class="idea-card-head">
            <span class="idea-glyph"><Lightbulb :size="23" aria-hidden="true" /></span>
            <span class="idea-stage" :data-stage="idea.status"
                ><i aria-hidden="true" />{{ stages[idea.status] }}</span
            >
        </div>
        <div class="idea-card-details">
            <div class="idea-card-content">
                <h3>{{ idea.workingTitle }}</h3>
                <p v-if="idea.premise || layout === 'grid'">
                    {{ idea.premise || 'Задумка пока без описания.' }}
                </p>
                <div v-if="idea.matchedScript" class="idea-script-match">
                    <Pencil :size="14" aria-hidden="true" />
                    <span :title="idea.matchedScript.label"
                        >Сценарий · {{ idea.matchedScript.label }}</span
                    >
                </div>
            </div>
            <div v-if="visibleTags.length" class="idea-tags">
                <span
                    v-for="tag in visibleTags"
                    :key="tag.id"
                    class="idea-tag"
                    :data-color="tag.color"
                    :title="tag.name"
                    >{{ tag.name }}</span
                >
                <span v-if="hiddenTags" class="idea-tag idea-tag-more">+{{ hiddenTags }}</span>
            </div>
            <span
                v-else-if="layout === 'list'"
                class="idea-tags idea-tags--empty"
                aria-hidden="true"
                >—</span
            >
        </div>
        <div class="idea-card-footer">
            <time :datetime="idea.updatedAt"
                ><Clock3 :size="14" aria-hidden="true" />{{ dateLabel(idea.updatedAt) }}</time
            >
            <span class="idea-open" aria-hidden="true">
                <span v-if="layout === 'grid'">Открыть</span><ChevronRight :size="16" />
            </span>
        </div>
    </RouterLink>
</template>
