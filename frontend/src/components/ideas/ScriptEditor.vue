<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, shallowRef } from 'vue';
import { Check, Layers, Save, Tag as TagIcon, TriangleAlert } from '@lucide/vue';
import type { ScriptsApi } from '../../api/scriptsApi';
import type { MetadataApi } from '../../api/metadataApi';
import {
    removeFieldValues,
    replaceAssignedTag,
    type FieldChanges,
    type Tag,
} from '../../models/Idea.model';
import type { Script, ScriptSnapshot } from '../../models/Script.model';
import { useScriptDraft } from '../../composables/useScriptDraft';
import { toast } from '../../composables/useToast';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import AppTooltip from '../ui/AppTooltip.vue';
import BaseTextControl from '../ui/BaseTextControl.vue';
import ScriptHistory from './ScriptHistory.vue';
import ScriptLabelDialog from './ScriptLabelDialog.vue';
import TagsDrawer from '../metadata/TagsDrawer.vue';
import FieldsDrawer from '../metadata/FieldsDrawer.vue';

const props = defineProps<{
    script: Script;
    api: ScriptsApi;
    metadata: MetadataApi;
    recoveryKey?: string;
}>();
const emit = defineEmits<{ tagChanged: [id: number, tag?: Tag]; fieldsDeleted: [ids: number[]] }>();
const tagsOpen = ref(false);
const assignedTags = ref(props.script.tags ?? []);
const fieldsOpen = ref(false);
const fields = ref(props.script.fields ?? {});
const fieldCount = computed(() => Object.keys(fields.value).length);

async function applyFields(changes: FieldChanges) {
    fields.value = (await props.api.setFields(props.script.id, changes)).data;
    if (changes.deletedFieldIds.length) emit('fieldsDeleted', changes.deletedFieldIds);
}

function removeFields(ids: number[]) {
    fields.value = removeFieldValues(fields.value, ids);
}

async function applyTags(ids: number[]) {
    assignedTags.value = (await props.api.setTags(props.script.id, ids)).data;
}

function updateTag(id: number, tag?: Tag) {
    assignedTags.value = replaceAssignedTag(assignedTags.value, id, tag);
}

const history = defineModel<boolean>('history', { required: true });
const { text, revision, dirty, saving, conflict, error, edit, flush, handleError, useServer } =
    useScriptDraft(props.script, props.api, props.recoveryKey);
const busy = ref(false);
const snapshotOpen = ref(false);
const historyRefresh = ref(0);
const compareOpen = ref(false);
const comparing = ref(false);
const remote = shallowRef<Script>();
const compareError = ref('');
const compareRequest = new AbortController();
const editor = ref<HTMLElement>();
let sizeObserver: ResizeObserver | undefined;

onMounted(() => {
    const panel = editor.value;
    const page = panel?.closest<HTMLElement>('.idea-detail-page');
    const field = panel?.querySelector('textarea');
    const footer = panel?.querySelector('footer');
    if (!panel || !page || !field || !footer) return;

    const fit = () => {
        if (!field.getClientRects().length) return;
        const top = field.getBoundingClientRect().top + window.scrollY;
        const bottom =
            footer.offsetHeight +
            panel.clientTop +
            parseFloat(getComputedStyle(page).paddingBottom);
        panel.style.setProperty(
            '--script-field-height',
            Math.floor(document.documentElement.clientHeight - top - bottom) + 'px',
        );
    };
    sizeObserver = new ResizeObserver(fit);
    for (const element of [...page.children, panel, footer]) sizeObserver.observe(element);
    window.addEventListener('resize', fit);
    onScopeDispose(() => window.removeEventListener('resize', fit));
    fit();
});

const integer = new Intl.NumberFormat('ru');
const plural = new Intl.PluralRules('ru');
const wordForms: Record<string, string> = { one: 'слово', few: 'слова', many: 'слов' };
const wordCount = computed(() => {
    const normalized = text.value.trim();
    const count = normalized ? normalized.split(/\s+/u).length : 0;
    return integer.format(count) + ' ' + (wordForms[plural.select(count)] || 'слов');
});
const status = computed(() => {
    if (conflict.value) return 'Конфликт версий';
    if (error.value) return 'Не сохранено';
    if (saving.value) return 'Сохраняем…';
    if (dirty.value) return 'Есть изменения…';
    return 'Сохранено';
});

async function prepareToLeave() {
    if (busy.value || comparing.value) return false;
    return (!dirty.value && !saving.value) || (await flush());
}

function beforeUnload(event: BeforeUnloadEvent) {
    if (dirty.value || saving.value || busy.value) event.preventDefault();
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onScopeDispose(() => {
    window.removeEventListener('beforeunload', beforeUnload);
    compareRequest.abort();
    sizeObserver?.disconnect();
});

async function openSnapshot() {
    if (busy.value) return;
    if (await flush()) snapshotOpen.value = true;
    else toast.warning('Черновик ещё не сохранён');
}

async function versionAction<T>(action: () => Promise<T>) {
    busy.value = true;
    try {
        if (!(await flush())) throw new Error('Сначала сохрани черновик или разреши конфликт.');
        try {
            return await action();
        } catch (failure) {
            handleError(failure);
            const message = conflict.value
                ? 'Сценарий изменился. Закрой панель и сравни черновики.'
                : error.value;
            throw new Error(message);
        }
    } finally {
        busy.value = false;
    }
}

async function snapshot(label: string) {
    await versionAction(() =>
        props.api.snapshot(props.script.id, { label, revision: revision.value }),
    );
    historyRefresh.value++;
    history.value = true;
    toast.success('Версия сохранена', label);
}

async function restore(version: ScriptSnapshot) {
    const restored = await versionAction(() =>
        props.api.restore(props.script.id, version.id, revision.value),
    );
    useServer(restored);
    historyRefresh.value++;
    toast.success('Версия восстановлена');
}

async function compare() {
    if (comparing.value) return;
    compareOpen.value = true;
    comparing.value = true;
    remote.value = undefined;
    compareError.value = '';
    try {
        remote.value = await props.api.show(props.script.id, compareRequest.signal);
    } catch {
        if (!compareRequest.signal.aborted)
            compareError.value = 'Не удалось загрузить текст с сервера.';
    } finally {
        comparing.value = false;
    }
}

async function resolveConflict(keepMine: boolean) {
    if (!remote.value || comparing.value) return;
    useServer(remote.value, keepMine);
    compareOpen.value = false;
    if (!keepMine) toast.info('Загружен текст с сервера');
    else if (await flush()) toast.success('Твой черновик сохранён');
}

function saveShortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flush();
    }
}

defineExpose({ prepareToLeave, updateTag, removeFields, currentText: () => text.value });
</script>

<template>
    <section
        ref="editor"
        class="studio-surface script-editor"
        :aria-label="script.label"
        @keydown="saveShortcut"
    >
        <header class="script-editor-header">
            <div class="script-editor-heading">
                <AppTooltip :text="script.label">
                    <h2 class="panel-title">{{ script.label }}</h2>
                </AppTooltip>
                <p
                    class="script-save-status"
                    :class="{ 'is-warning': conflict || error }"
                    role="status"
                >
                    <TriangleAlert v-if="conflict || error" :size="14" aria-hidden="true" />
                    <Check v-else-if="!dirty && !saving" :size="14" aria-hidden="true" />{{
                        status
                    }}
                </p>
            </div>
            <div class="script-editor-actions">
                <TagsDrawer
                    v-model="tagsOpen"
                    title="Теги сценария"
                    :assigned="assignedTags"
                    :api="metadata"
                    :apply="applyTags"
                    @tag-changed="(id, tag) => emit('tagChanged', id, tag)"
                >
                    <template #trigger>
                        <BaseButton variant="secondary">
                            <template #leading><TagIcon /></template>Теги<span
                                v-if="assignedTags.length"
                            >
                                · {{ assignedTags.length }}</span
                            >
                        </BaseButton>
                    </template>
                </TagsDrawer>
                <FieldsDrawer
                    v-model="fieldsOpen"
                    title="Поля сценария"
                    :values="fields"
                    :list="metadata.listFields"
                    :apply="applyFields"
                >
                    <template #trigger>
                        <BaseButton variant="secondary">
                            <template #leading><Layers /></template>Поля<span v-if="fieldCount">
                                · {{ fieldCount }}</span
                            >
                        </BaseButton>
                    </template>
                </FieldsDrawer>
                <ScriptHistory
                    v-model="history"
                    :script-id="script.id"
                    :api="api"
                    :refresh="historyRefresh"
                    :restore="restore"
                />
                <BaseButton @click="openSnapshot"
                    ><template #leading><Save /></template>Сохранить версию</BaseButton
                >
            </div>
        </header>
        <div v-if="conflict || error" class="script-notice">
            <span>{{
                conflict
                    ? 'На сервере есть свежий черновик. Твой текст остался в редакторе.'
                    : error
            }}</span>
            <BaseButton v-if="conflict" variant="secondary" size="sm" @click="compare"
                >Сравнить</BaseButton
            >
            <BaseButton v-else variant="secondary" size="sm" @click="flush">Повторить</BaseButton>
        </div>
        <BaseTextControl
            multiline
            aria-label="Текст сценария"
            maxlength="100000"
            placeholder="Напиши первую сцену…"
            spellcheck="true"
            variant="editor"
            :value="text"
            :disabled="busy"
            @input="edit(($event.target as HTMLTextAreaElement).value)"
        />
        <footer class="script-editor-footer">
            <span>Автосохранение</span><span>{{ wordCount }}</span>
        </footer>

        <ScriptLabelDialog
            v-model="snapshotOpen"
            title="Сохранить версию"
            description="Дай имя текущей редакции сценария."
            placeholder="Например, после правок финала"
            submit-label="Сохранить версию"
            :action="snapshot"
        />

        <AppDialog
            v-model="compareOpen"
            title="Сравнить черновики"
            description="Выбери, какой текст останется в текущем сценарии."
        >
            <p v-if="comparing" class="muted-text" role="status">Загружаем текст с сервера…</p>
            <p v-else-if="compareError" class="studio-alert" role="alert">{{ compareError }}</p>
            <div v-else-if="remote" class="draft-comparison">
                <article>
                    <h3>Мой текст</h3>
                    <pre>{{ text || 'Текст пуст.' }}</pre>
                </article>
                <article>
                    <h3>На сервере</h3>
                    <pre>{{ remote.draftText || 'Текст пуст.' }}</pre>
                </article>
            </div>
            <template #footer>
                <template v-if="remote">
                    <BaseButton variant="secondary" @click="resolveConflict(false)"
                        >Загрузить с сервера</BaseButton
                    >
                    <BaseButton @click="resolveConflict(true)">Сохранить мой текст</BaseButton>
                </template>
                <BaseButton v-else-if="compareError" variant="secondary" @click="compare"
                    >Повторить</BaseButton
                >
            </template>
        </AppDialog>
    </section>
</template>
