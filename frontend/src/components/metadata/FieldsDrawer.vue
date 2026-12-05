<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Link, Pencil, Plus, Trash2, Undo2 } from '@lucide/vue';
import type { ErrorText } from '../../api/http';
import type { Field, FieldChanges, FieldValue } from '../../models/Idea.model';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import { fieldDraft, httpLink, parseField, type FieldDraft } from './fieldDraft';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import FieldRowEditor from './FieldRowEditor.vue';
import '../../styles/metadata.css';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    title: string;
    values: Record<number, FieldValue>;
    list: (signal: AbortSignal) => Promise<{ data: Field[] }>;
    apply: (changes: FieldChanges) => Promise<void>;
}>();
const fields = ref<Field[]>([]);
const newRows = ref<{ key: number; draft: FieldDraft }[]>([]);
const edits = ref<Record<number, FieldDraft>>({});
const deleted = ref<number[]>([]);
const errors = ref<Record<string, ReturnType<typeof parseField>['errors']>>({});
const loadAttempt = ref(0);
const loading = ref(false);
const loadError = ref<ErrorText>();
const error = ref<ErrorText>();
const busy = ref(false);
const pendingDelete = ref<Field>();
const deleteOpen = ref(false);
let nextRow = 0;
const changed = computed(
    () => newRows.value.length || Object.keys(edits.value).length || deleted.value.length,
);

watch([open, loadAttempt], async ([visible], _previous, onCleanup) => {
    if (!visible) return;
    const request = new AbortController();
    onCleanup(() => request.abort());
    fields.value = [];
    newRows.value = [];
    edits.value = {};
    deleted.value = [];
    errors.value = {};
    error.value = undefined;
    loadError.value = undefined;
    loading.value = true;
    try {
        const result = await props.list(request.signal);
        if (!request.signal.aborted) fields.value = result.data;
    } catch (failure) {
        if (!request.signal.aborted) loadError.value = describeError(failure, 'LOAD_FAILED');
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
});

function clear(key: string) {
    delete errors.value[key];
    error.value = undefined;
}

function labelValue(value: FieldValue | undefined) {
    if (value === true) return 'Да';
    if (value === false) return 'Нет';
    return value ?? 'Без значения';
}

function markDeleted() {
    const field = pendingDelete.value;
    if (field) deleted.value.push(field.id);
}

async function save() {
    if (busy.value || !changed.value) return;
    const changes: FieldChanges = {
        values: [],
        newFields: [],
        editedFields: [],
        deletedFieldIds: [...deleted.value],
    };
    errors.value = {};
    error.value = undefined;

    function validate(key: string, draft: FieldDraft) {
        const { definition, value, errors: issues } = parseField(draft);
        if (Object.keys(issues).length) errors.value[key] = issues;
        return { definition, value };
    }

    for (const { key, draft } of newRows.value)
        changes.newFields.push(validate('new-' + key, draft));
    for (const field of fields.value) {
        const draft = edits.value[field.id];
        if (!draft) continue;
        const { definition, value } = validate('field-' + field.id, draft);
        const definitionChanged =
            definition.name !== field.name ||
            definition.kind !== field.kind ||
            JSON.stringify(definition.options) !== JSON.stringify(field.options);
        if (definitionChanged) changes.editedFields.push({ fieldId: field.id, definition, value });
        else if (value !== (props.values[field.id] ?? null))
            changes.values.push({ fieldId: field.id, value });
    }
    if (Object.keys(errors.value).length) {
        error.value = { code: 'VALIDATION_FAILED' };
        return;
    }
    if (!Object.values(changes).some((items) => items.length)) {
        open.value = false;
        return;
    }
    busy.value = true;
    try {
        await props.apply(changes);
        open.value = false;
        toast.success('Поля сохранены');
    } catch (failure) {
        error.value = describeError(failure, 'SAVE_FAILED');
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <AppDialog
        v-model="open"
        :title="title"
        description="Добавляй свои поля и заполняй значения."
        side="right"
        :busy="busy"
        :error-language="Boolean(error || loadError)"
    >
        <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
        <div class="dialog-form">
            <p v-if="loading" class="muted-text" role="status">Загружаем поля…</p>
            <template v-else-if="loadError">
                <p class="studio-alert" role="alert">{{ translateError(loadError) }}</p>
                <BaseButton variant="secondary" @click="loadAttempt++">Повторить</BaseButton>
            </template>
            <template v-else>
                <BaseButton
                    variant="dashed"
                    block
                    :disabled="busy || newRows.length >= 12"
                    @click="newRows.push({ key: ++nextRow, draft: fieldDraft() })"
                    ><template #leading><Plus /></template>Добавить поле</BaseButton
                >
                <FieldRowEditor
                    v-for="(row, index) in newRows"
                    :key="row.key"
                    v-model="row.draft"
                    title="Новое поле"
                    :disabled="busy"
                    :errors="errors['new-' + row.key]"
                    @change="clear('new-' + row.key)"
                    @discard="
                        newRows.splice(index, 1);
                        clear('new-' + row.key);
                    "
                />
                <ul v-if="fields.length" class="metadata-list">
                    <li v-for="field in fields" :key="field.id" class="metadata-property">
                        <FieldRowEditor
                            v-if="edits[field.id]"
                            v-model="edits[field.id]"
                            title="Редактирование поля"
                            :disabled="busy"
                            :errors="errors['field-' + field.id]"
                            @change="clear('field-' + field.id)"
                            @discard="
                                delete edits[field.id];
                                clear('field-' + field.id);
                            "
                        />
                        <div v-else class="metadata-row">
                            <div class="metadata-property-value">
                                <strong>{{ field.name }}</strong>
                                <small v-if="deleted.includes(field.id)"
                                    >Будет удалено после сохранения</small
                                >
                                <a
                                    v-else-if="
                                        field.kind === 'link' &&
                                        typeof values[field.id] === 'string' &&
                                        httpLink(String(values[field.id]))
                                    "
                                    :href="String(values[field.id])"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    ><Link :size="14" aria-hidden="true" /><span>{{
                                        values[field.id]
                                    }}</span></a
                                >
                                <small v-else>{{
                                    labelValue(
                                        field.kind === 'select'
                                            ? field.options.find(
                                                  ({ id }) => id === values[field.id],
                                              )?.label
                                            : values[field.id],
                                    )
                                }}</small>
                            </div>
                            <div class="metadata-row-actions">
                                <BaseButton
                                    v-if="deleted.includes(field.id)"
                                    variant="ghost"
                                    size="sm"
                                    icon-only
                                    :aria-label="'Вернуть поле ' + field.name"
                                    :disabled="busy"
                                    @click="deleted = deleted.filter((id) => id !== field.id)"
                                    ><template #leading><Undo2 /></template
                                ></BaseButton>
                                <template v-else>
                                    <BaseButton
                                        variant="ghost"
                                        size="sm"
                                        icon-only
                                        :aria-label="'Редактировать поле ' + field.name"
                                        :disabled="busy"
                                        @click="
                                            edits[field.id] = fieldDraft(field, values[field.id])
                                        "
                                        ><template #leading><Pencil /></template
                                    ></BaseButton>
                                    <BaseButton
                                        variant="ghost"
                                        size="sm"
                                        icon-only
                                        :aria-label="'Удалить поле ' + field.name"
                                        :disabled="busy"
                                        @click="
                                            pendingDelete = field;
                                            deleteOpen = true;
                                        "
                                        ><template #leading><Trash2 /></template
                                    ></BaseButton>
                                </template>
                            </div>
                        </div>
                    </li>
                </ul>
            </template>
            <p v-if="error" class="studio-alert" role="alert">{{ translateError(error) }}</p>
        </div>
        <ConfirmDialog
            v-model="deleteOpen"
            title="Удалить поле?"
            :description="
                'После сохранения поле «' +
                pendingDelete?.name +
                '» и его значения исчезнут из всех идей, сценариев и материалов.'
            "
            confirm-label="Удалить поле"
            failure-message="Не удалось отметить поле для удаления."
            :action="markDeleted"
        />
        <template #footer>
            <BaseButton variant="secondary" :disabled="busy" @click="open = false"
                >Закрыть</BaseButton
            >
            <BaseButton :loading="busy" :disabled="loading || !changed" @click="save"
                >Сохранить поля</BaseButton
            >
        </template>
    </AppDialog>
</template>
