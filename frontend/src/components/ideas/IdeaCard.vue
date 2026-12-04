<script setup lang="ts">
import { ChevronRight, Clock3, Lightbulb, Pencil } from '@lucide/vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { stages, type Idea } from '../../models/Idea.model';

defineProps<{ idea: Idea; to: RouteLocationRaw }>();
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
        <div class="idea-card-content">
            <h3>{{ idea.workingTitle }}</h3>
            <p>{{ idea.premise || 'Задумка пока без описания.' }}</p>
            <div v-if="idea.tags?.length" class="idea-tags">
                <span
                    v-for="tag in idea.tags.slice(0, 3)"
                    :key="tag.id"
                    class="idea-tag"
                    :data-color="tag.color"
                    >{{ tag.name }}</span
                >
                <span v-if="idea.tags.length > 3" class="idea-tag"
                    >+{{ idea.tags.length - 3 }}</span
                >
            </div>
            <div v-if="idea.matchedScript" class="idea-script-match">
                <Pencil :size="14" aria-hidden="true" />
                <span :title="idea.matchedScript.label"
                    >Сценарий · {{ idea.matchedScript.label }}</span
                >
            </div>
        </div>
        <div class="idea-card-footer">
            <time :datetime="idea.updatedAt"
                ><Clock3 :size="14" aria-hidden="true" />{{ dateLabel(idea.updatedAt) }}</time
            >
            <span class="idea-open">Открыть<ChevronRight :size="16" aria-hidden="true" /></span>
        </div>
    </RouterLink>
</template>
