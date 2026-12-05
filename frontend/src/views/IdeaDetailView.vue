<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import {
    ArrowLeft,
    Clapperboard,
    FolderOpen,
    Lightbulb,
    Paperclip,
    Pencil,
    Plus,
} from '@lucide/vue';
import { createAnimationsApi } from '../api/animationsApi';
import { createAttachmentsApi } from '../api/attachmentsApi';
import { ApiError } from '../api/http';
import { demoStudio, ideasApi } from '../api/ideasApi';
import { createMetadataApi } from '../api/metadataApi';
import { createScriptsApi } from '../api/scriptsApi';
import { withPageLoading } from '../composables/usePageLoader';
import { useSession } from '../composables/useSession';
import { toast } from '../composables/useToast';
import {
    removeFieldValues,
    replaceAssignedTag,
    stages,
    type Idea,
    type IdeaUpdate,
    type Tag,
} from '../models/Idea.model';
import type { Script } from '../models/Script.model';
import { ideaId, libraryLocation } from '../router/ideaLocation';
import BaseButton from '../components/ui/BaseButton.vue';
import AppTooltip from '../components/ui/AppTooltip.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import IdeaEditDialog from '../components/ideas/IdeaEditDialog.vue';
import ScriptEditor from '../components/ideas/ScriptEditor.vue';
import ScriptItemActions from '../components/ideas/ScriptItemActions.vue';
import ScriptLabelDialog from '../components/ideas/ScriptLabelDialog.vue';
import IdeaMaterials from '../components/materials/IdeaMaterials.vue';
import IdeaAnimations from '../components/animations/IdeaAnimations.vue';
import '../styles/editor.css';

const emit = defineEmits<{ signIn: [] }>();
const route = useRoute();
const router = useRouter();
const { profile } = useSession();
const id = computed(() => ideaId(route.params.id));
const demo = computed(() => route.query.demo === '1');
const needsAccount = computed(() => !demo.value && !profile.value);
const back = computed(() => libraryLocation(router, route.query.from));
const api = computed(() => createScriptsApi(id.value || 0, demo.value));
const attachmentsApi = computed(() => createAttachmentsApi(id.value || 0, demo.value));
const animationsApi = computed(() => createAnimationsApi(id.value || 0));
const metadataApi = computed(() => createMetadataApi(demo.value));
const showMaterials = computed(() => route.query.view === 'materials');
const showAnimations = computed(() => showMaterials.value && route.query.section === 'animations');
const materialsVisited = ref(showMaterials.value);
const materialsPanel = ref<InstanceType<typeof IdeaMaterials>>();
const animationsPanel = ref<InstanceType<typeof IdeaAnimations>>();
const uploading = computed(() =>
    Boolean(materialsPanel.value?.uploading || animationsPanel.value?.uploading),
);
const idea = shallowRef<Idea>();
const variants = ref<Script[]>([]);
const activeScript = shallowRef<Script>();
const editor = ref<InstanceType<typeof ScriptEditor>>();
const creating = ref(false);
const createOpen = ref(false);
const editOpen = computed({
    get: () => route.query.edit === '1',
    set: (open: boolean) => {
        void router.replace({ query: { ...route.query, edit: open ? '1' : undefined } });
    },
});
const loading = ref(true);
const loadingScript = ref(false);
const error = ref('');
const scriptError = ref('');
const selectedId = computed(() => resolveScriptId(route.query.script));
const history = computed({
    get: () => !showMaterials.value && !editOpen.value && route.query.versions === '1',
    set: (open: boolean) => {
        void router.replace({ query: { ...route.query, versions: open ? '1' : undefined } });
    },
});
function draftKey(script: Script | undefined) {
    return !demo.value && profile.value && script
        ? ['what-if-vue:draft', profile.value.id, script.ideaId, script.id].join(':')
        : undefined;
}
const recoveryKey = computed(() => draftKey(activeScript.value));

let ideaRequest: AbortController | undefined;
let scriptRequest: AbortController | undefined;
let deleted = false;

function resolveScriptId(query: typeof route.query.script) {
    return (variants.value.find((variant) => variant.id === ideaId(query)) || variants.value[0])
        ?.id;
}

async function loadIdea() {
    ideaRequest?.abort();
    scriptRequest?.abort();
    deleted = false;
    materialsVisited.value = showMaterials.value;
    idea.value = undefined;
    activeScript.value = undefined;
    variants.value = [];
    loadingScript.value = false;
    error.value = '';
    const currentId = id.value;
    if (!currentId || needsAccount.value) {
        loading.value = false;
        return;
    }

    const request = new AbortController();
    ideaRequest = request;
    loading.value = true;
    try {
        const [item, scripts] = await withPageLoading(() =>
            Promise.all([
                demo.value
                    ? demoStudio.idea(currentId)
                    : ideasApi.show(currentId, { signal: request.signal }),
                api.value.list(request.signal),
            ]),
        );
        if (request.signal.aborted) return;
        idea.value = item;
        variants.value = scripts.data;
    } catch (failure) {
        if (!request.signal.aborted) {
            error.value =
                failure instanceof ApiError && failure.status === 404
                    ? 'Эта идея недоступна.'
                    : 'Не удалось загрузить идею.';
        }
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
}

async function loadScript() {
    scriptRequest?.abort();
    activeScript.value = undefined;
    scriptError.value = '';
    const selected = selectedId.value;
    if (!idea.value || !selected) {
        loadingScript.value = false;
        return;
    }

    const request = new AbortController();
    scriptRequest = request;
    loadingScript.value = true;
    try {
        const item = await withPageLoading(() => api.value.show(selected, request.signal));
        if (!request.signal.aborted) activeScript.value = item;
    } catch {
        if (!request.signal.aborted) scriptError.value = 'Не удалось открыть сценарий.';
    } finally {
        if (!request.signal.aborted) loadingScript.value = false;
    }
}

async function canLeave() {
    if (deleted) return true;
    if (!canLeaveMaterials()) return false;
    if (!creating.value && (!editor.value || (await editor.value.prepareToLeave()))) return true;
    toast.warning(
        'Черновик ещё не сохранён',
        'Разреши конфликт или дождись завершения сохранения.',
    );
    return false;
}

function canLeaveMaterials() {
    if (!uploading.value) return true;
    toast.info('Файлы загружаются', 'Дождись окончания загрузки, чтобы перейти дальше.');
    return false;
}

function beforeUnload(event: BeforeUnloadEvent) {
    event.preventDefault();
    event.returnValue = '';
}

function sectionLocation(section: 'scripts' | 'materials' | 'animations') {
    return {
        query: {
            ...route.query,
            view: section === 'scripts' ? undefined : 'materials',
            section: section === 'animations' ? 'animations' : undefined,
            versions: undefined,
            edit: undefined,
        },
    };
}

function selectScript(scriptId: number) {
    return router.push({ query: { ...route.query, script: String(scriptId) } });
}

async function openCreate() {
    if (await canLeave()) createOpen.value = true;
}

async function createVariant(label: string, copy: boolean) {
    creating.value = true;
    let created: Script;
    try {
        created = await api.value.create({
            label,
            ...(copy && editor.value ? { draftText: editor.value.currentText() } : {}),
        });
    } finally {
        creating.value = false;
    }
    variants.value.push(created);
    await selectScript(created.id);
    toast.success('Вариант создан', created.label);
}

async function renameVariant(script: Script, label: string) {
    const client = api.value;
    const updated = await client.rename(script.id, label);
    if (client !== api.value) return;
    variants.value = variants.value.map((item) =>
        item.id === updated.id ? { ...item, label: updated.label } : item,
    );
    if (activeScript.value?.id === updated.id) {
        activeScript.value = { ...activeScript.value, label: updated.label };
    } else if (selectedId.value === updated.id && loadingScript.value) {
        void loadScript();
    }
    toast.success('Сценарий переименован', updated.label);
}

async function deleteVariant(script: Script) {
    const client = api.value;
    const key = draftKey(script);
    await client.delete(script.id);
    if (client !== api.value) return;

    const wasSelected = selectedId.value === script.id;
    variants.value = variants.value.filter((item) => item.id !== script.id);
    if (wasSelected) {
        await router.replace({
            query: { ...route.query, script: undefined, versions: undefined },
        });
    }
    if (key) {
        try {
            sessionStorage.removeItem(key);
        } catch {
            // Storage can be unavailable in the browser.
        }
    }
    toast.success('Сценарий удалён', script.label);
}

function updateIdea(changes: IdeaUpdate) {
    const target = idea.value;
    if (!target) return Promise.reject(new Error('Идея недоступна.'));
    return demo.value
        ? demoStudio.updateIdea(target.id, changes)
        : ideasApi.update(target.id, changes);
}

function replaceIdea(updated: Idea) {
    if (idea.value?.id === updated.id) idea.value = updated;
}

function materialTagChanged(id: number, tag?: Tag) {
    if (idea.value)
        idea.value = { ...idea.value, tags: replaceAssignedTag(idea.value.tags, id, tag) };
    editor.value?.updateTag(id, tag);
}

function scriptTagChanged(id: number, tag?: Tag) {
    materialTagChanged(id, tag);
    materialsPanel.value?.updateTag(id, tag);
}

function ideaTagChanged(id: number, tag?: Tag) {
    editor.value?.updateTag(id, tag);
    materialsPanel.value?.updateTag(id, tag);
}

function materialFieldsDeleted(ids: number[]) {
    if (idea.value)
        idea.value = { ...idea.value, fields: removeFieldValues(idea.value.fields, ids) };
    editor.value?.removeFields(ids);
}

function scriptFieldsDeleted(ids: number[]) {
    materialFieldsDeleted(ids);
    materialsPanel.value?.removeFields(ids);
}

function ideaFieldsDeleted(ids: number[]) {
    editor.value?.removeFields(ids);
    materialsPanel.value?.removeFields(ids);
}

async function deleteIdea() {
    const target = idea.value;
    if (!target || !(await canLeave())) throw new Error();
    const isDemo = demo.value;
    if (isDemo) await demoStudio.deleteIdea(target.id);
    else await ideasApi.delete(target.id);
    toast.success('Идея удалена', target.workingTitle);
    if (idea.value?.id !== target.id || demo.value !== isDemo) return;
    deleted = true;
    await router.replace(back.value);
}

watch(
    [id, demo, needsAccount],
    () => {
        void loadIdea();
    },
    { immediate: true },
);
watch([() => idea.value?.id, selectedId], () => {
    void loadScript();
});
watch(showMaterials, (visible) => {
    if (visible) materialsVisited.value = true;
});
watch(uploading, (busy) => {
    if (busy) window.addEventListener('beforeunload', beforeUnload);
    else window.removeEventListener('beforeunload', beforeUnload);
});
onBeforeRouteLeave(canLeave);
onBeforeRouteUpdate((to, from) => {
    if (
        to.params.id !== from.params.id ||
        to.query.demo !== from.query.demo ||
        resolveScriptId(to.query.script) !== resolveScriptId(from.query.script)
    )
        return canLeave();
    if (to.query.view !== from.query.view || to.query.section !== from.query.section)
        return canLeaveMaterials();
    return true;
});
onScopeDispose(() => {
    ideaRequest?.abort();
    scriptRequest?.abort();
    window.removeEventListener('beforeunload', beforeUnload);
});
</script>

<template>
    <div
        class="studio-page idea-detail-page"
        :class="{ 'studio-page--script': !showMaterials }"
        :aria-busy="loading || (!showMaterials && loadingScript)"
    >
        <BaseButton variant="ghost" size="sm" class="idea-back" :to="back">
            <template #leading><ArrowLeft /></template>Библиотека
        </BaseButton>
        <EmptyState
            v-if="needsAccount"
            class="studio-surface"
            title="Войди, чтобы открыть идею"
            description="Эта идея находится в личной библиотеке."
        >
            <BaseButton @click="emit('signIn')">Войти</BaseButton>
        </EmptyState>
        <div v-else-if="loading" class="studio-surface editor-placeholder" role="status">
            <span class="muted-text">Открываем идею…</span>
        </div>
        <EmptyState v-else-if="!idea" class="studio-surface" :title="error || 'Идея не найдена'">
            <BaseButton v-if="error" variant="secondary" @click="loadIdea">Повторить</BaseButton>
            <BaseButton v-else variant="secondary" :to="back">К библиотеке</BaseButton>
        </EmptyState>

        <template v-else>
            <header class="idea-overview">
                <div class="idea-overview-main">
                    <span class="idea-glyph detail-glyph">
                        <Lightbulb :size="22" aria-hidden="true" />
                    </span>
                    <div class="idea-overview-text">
                        <h1 class="page-title">{{ idea.workingTitle }}</h1>
                        <div class="idea-overview-meta">
                            <span class="idea-stage" :data-stage="idea.status"
                                ><i aria-hidden="true" />{{ stages[idea.status] }}</span
                            >
                            <BaseButton
                                variant="ghost"
                                size="sm"
                                icon-only
                                aria-label="Редактировать"
                                title="Редактировать идею"
                                @click="editOpen = true"
                            >
                                <template #leading><Pencil /></template>
                            </BaseButton>
                        </div>
                        <p v-if="idea.premise" class="page-subtitle">{{ idea.premise }}</p>
                        <div
                            v-if="idea.tags?.length"
                            class="idea-tags"
                            role="group"
                            aria-label="Теги идеи"
                        >
                            <span
                                v-for="tag in idea.tags"
                                :key="tag.id"
                                class="idea-tag"
                                :data-color="tag.color"
                                >{{ tag.name }}</span
                            >
                        </div>
                    </div>
                </div>

                <nav class="script-sections" aria-label="Разделы идеи">
                    <BaseButton
                        variant="ghost"
                        :to="sectionLocation('scripts')"
                        :aria-current="showMaterials ? undefined : 'page'"
                    >
                        <template #leading><Pencil /></template>Сценарии
                    </BaseButton>
                    <BaseButton
                        variant="ghost"
                        :to="sectionLocation(showAnimations ? 'animations' : 'materials')"
                        :aria-current="showMaterials ? 'page' : undefined"
                    >
                        <template #leading><Paperclip /></template>Материалы
                    </BaseButton>
                </nav>
            </header>
            <details v-if="idea.notes" class="studio-surface detail-notes">
                <summary>Заметки</summary>
                <p>{{ idea.notes }}</p>
            </details>

            <nav v-if="showMaterials" class="material-sections" aria-label="Разделы материалов">
                <BaseButton
                    variant="ghost"
                    size="sm"
                    :to="sectionLocation('materials')"
                    :aria-current="showAnimations ? undefined : 'page'"
                >
                    <template #leading><FolderOpen /></template>Файлы
                </BaseButton>
                <BaseButton
                    variant="ghost"
                    size="sm"
                    :to="sectionLocation('animations')"
                    :aria-current="showAnimations ? 'page' : undefined"
                >
                    <template #leading><Clapperboard /></template>HTML-анимации
                </BaseButton>
            </nav>
            <IdeaMaterials
                v-if="materialsVisited"
                v-show="showMaterials && !showAnimations"
                ref="materialsPanel"
                :key="idea.id"
                :api="attachmentsApi"
                :metadata="metadataApi"
                :scripts="variants"
                :current-variant-id="selectedId"
                :active="showMaterials && !showAnimations"
                @tag-changed="materialTagChanged"
                @fields-deleted="materialFieldsDeleted"
            />
            <IdeaAnimations
                v-if="showAnimations"
                ref="animationsPanel"
                :key="idea.id"
                :api="animationsApi"
                :demo="demo"
                :scripts="variants"
                :current-variant-id="selectedId"
                @sign-in="emit('signIn')"
            />

            <div v-show="!showMaterials" class="script-workspace">
                <section class="studio-surface script-sidebar" aria-label="Варианты сценария">
                    <header>
                        <h2 class="panel-title">Сценарии</h2>
                        <BaseButton
                            variant="ghost"
                            size="sm"
                            icon-only
                            aria-label="Добавить сценарий"
                            @click="openCreate"
                        >
                            <template #leading><Plus /></template>
                        </BaseButton>
                    </header>
                    <div v-for="script in variants" :key="script.id" class="script-item-row">
                        <AppTooltip :text="script.label" overflow-selector=".button-label">
                            <BaseButton
                                variant="ghost"
                                block
                                class="script-variant"
                                :aria-pressed="selectedId === script.id"
                                @click="selectScript(script.id)"
                            >
                                <template #leading><Pencil /></template>{{ script.label }}
                            </BaseButton>
                        </AppTooltip>
                        <ScriptItemActions
                            kind="script"
                            :label="script.label"
                            :rename="(label) => renameVariant(script, label)"
                            :remove="() => deleteVariant(script)"
                        />
                    </div>
                    <BaseButton
                        variant="dashed"
                        block
                        class="script-variant script-add"
                        @click="openCreate"
                    >
                        <template #leading><Plus /></template>Добавить вариант
                    </BaseButton>
                </section>

                <div v-if="loadingScript" class="studio-surface editor-placeholder" role="status">
                    <span class="muted-text">Открываем сценарий…</span>
                </div>
                <EmptyState v-else-if="scriptError" class="studio-surface" :title="scriptError">
                    <BaseButton variant="secondary" @click="loadScript">Повторить</BaseButton>
                </EmptyState>
                <ScriptEditor
                    v-else-if="activeScript"
                    ref="editor"
                    :key="activeScript.id"
                    v-model:history="history"
                    :script="activeScript"
                    :api="api"
                    :metadata="metadataApi"
                    @tag-changed="scriptTagChanged"
                    @fields-deleted="scriptFieldsDeleted"
                    :recovery-key="recoveryKey"
                />
                <EmptyState
                    v-else
                    class="studio-surface"
                    title="Как начнётся история?"
                    description="Создай первый вариант сценария и запиши первую сцену."
                >
                    <BaseButton @click="openCreate">Написать сценарий</BaseButton>
                </EmptyState>
            </div>

            <IdeaEditDialog
                :key="idea.id"
                v-model="editOpen"
                :idea="idea"
                :api="metadataApi"
                :update="updateIdea"
                :remove="deleteIdea"
                @updated="replaceIdea"
                @tag-changed="ideaTagChanged"
                @fields-deleted="ideaFieldsDeleted"
            />
            <ScriptLabelDialog
                v-model="createOpen"
                title="Новый вариант"
                description="Назови вариант сценария."
                :initial-label="variants.length ? undefined : 'Основной сценарий'"
                :copy-available="Boolean(activeScript)"
                placeholder="Например, другой финал"
                submit-label="Создать вариант"
                :action="createVariant"
            />
        </template>
    </div>
</template>
