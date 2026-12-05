<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue';
import { Layers3, Tag as TagIcon } from '@lucide/vue';
import type { LocationQueryRaw } from 'vue-router';
import type { ErrorText } from '../../api/http';
import { createMetadataApi } from '../../api/metadataApi';
import { useSession } from '../../composables/useSession';
import { describeError, translateError } from '../../format/apiErrors';
import type { Field, IdeaQuery, Scope, Tag } from '../../models/Idea.model';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import FieldShell from '../ui/FieldShell.vue';
import TextField from '../ui/TextField.vue';

const props = defineProps<{ query: IdeaQuery }>();
const emit = defineEmits<{ apply: [patch: LocationQueryRaw] }>();
const { profile } = useSession();
const api = computed(() => createMetadataApi(!profile.value));

const tags = ref<Tag[]>([]);
const fields = ref<Field[]>([]);
const tagOpen = ref(false);
const fieldOpen = ref(false);
const tagError = ref<ErrorText>();
const fieldError = ref<ErrorText>();
const valueError = ref<ErrorText>();
const selectedTag = ref('any');
const selectedField = ref('any');
const tagScope = ref<Scope>('idea');
const fieldScope = ref<Scope>('idea');
const fieldValue = ref('');
const fieldMin = ref('');
const fieldMax = ref('');
const scopes = [
    { value: 'idea', label: 'Идеи' },
    { value: 'script', label: 'Сценарии' },
    { value: 'attachment', label: 'Материалы' },
];
const scopePrefix: Record<Scope, string> = {
    idea: '',
    script: 'Сценарий · ',
    attachment: 'Файл · ',
};
const selected = computed(() =>
    fields.value.find((field) => String(field.id) === selectedField.value),
);
const range = computed(() => selected.value?.kind === 'number' || selected.value?.kind === 'date');
const choices = computed(() => [
    { value: 'any', label: 'Любое заполненное' },
    ...(selected.value?.kind === 'boolean'
        ? [
              { value: 'value:true', label: 'Да' },
              { value: 'value:false', label: 'Нет' },
          ]
        : selected.value?.options.map(({ id, label }) => ({ value: 'value:' + id, label })) || []),
]);
const selectedFieldValue = computed(() => {
    if (selected.value?.kind !== 'select') return fieldValue.value;
    const options = selected.value.options;
    return (
        options.find(({ id }) => id === fieldValue.value)?.id ??
        options.find(({ label }) => label === fieldValue.value)?.id ??
        ''
    );
});
const activeTag = computed(() => tags.value.find((tag) => tag.id === props.query.tagId)?.name);
const activeField = computed(
    () => fields.value.find((field) => field.id === props.query.fieldId)?.name,
);
const requests = new AbortController();
onScopeDispose(() => requests.abort());

async function loadTags() {
    tagError.value = undefined;
    try {
        tags.value = (await api.value.listTags(requests.signal)).data;
    } catch (failure) {
        if (!requests.signal.aborted) tagError.value = describeError(failure, 'LOAD_FAILED');
    }
}

async function loadFields() {
    fieldError.value = undefined;
    try {
        fields.value = (await api.value.listFields(requests.signal)).data;
    } catch (failure) {
        if (!requests.signal.aborted) fieldError.value = describeError(failure, 'LOAD_FAILED');
    }
}

if (props.query.tagId) void loadTags();
if (props.query.fieldId) void loadFields();

function openTags() {
    selectedTag.value = props.query.tagId ? String(props.query.tagId) : 'any';
    tagScope.value = props.query.tagScope || 'idea';
    void loadTags();
}
function openFields() {
    selectedField.value = props.query.fieldId ? String(props.query.fieldId) : 'any';
    fieldScope.value = props.query.fieldScope || 'idea';
    fieldValue.value = props.query.fieldValue || '';
    fieldMin.value = props.query.fieldMin || '';
    fieldMax.value = props.query.fieldMax || '';
    valueError.value = undefined;
    void loadFields();
}

function applyTag() {
    const id = tags.value.find((tag) => String(tag.id) === selectedTag.value)?.id;
    emit('apply', { tagId: id, tagScope: id ? tagScope.value : undefined });
    tagOpen.value = false;
}

function clearValues() {
    fieldValue.value = '';
    fieldMin.value = '';
    fieldMax.value = '';
    valueError.value = undefined;
}

function applyField() {
    const field = selected.value;
    const minimum = fieldMin.value.trim();
    const maximum = fieldMax.value.trim();
    if (
        field?.kind === 'number' &&
        [minimum, maximum].some((value) => value && !Number.isFinite(Number(value)))
    ) {
        valueError.value = { code: 'FIELD_RANGE_NUMBER' };
        return;
    }
    if (
        range.value &&
        minimum &&
        maximum &&
        (field?.kind === 'number' ? Number(minimum) > Number(maximum) : minimum > maximum)
    ) {
        valueError.value = { code: 'FIELD_RANGE_INVALID', params: { min: minimum, max: maximum } };
        return;
    }

    emit('apply', {
        fieldId: field?.id,
        fieldScope: field ? fieldScope.value : undefined,
        fieldValue:
            field && !range.value ? selectedFieldValue.value.trim() || undefined : undefined,
        fieldMin: field && range.value ? minimum || undefined : undefined,
        fieldMax: field && range.value ? maximum || undefined : undefined,
    });
    fieldOpen.value = false;
}
</script>

<template>
    <AppDialog
        v-model="fieldOpen"
        title="Фильтр по полю"
        description="Найди идеи по полям идеи, сценария или материала."
        :error-language="Boolean(fieldError || valueError)"
        side="right"
    >
        <template #trigger>
            <BaseButton
                variant="secondary"
                :class="{ 'filter-active': query.fieldId }"
                @click="openFields"
            >
                <template #leading><Layers3 /></template>{{ scopePrefix[query.fieldScope ?? 'idea']
                }}{{ activeField || 'Поле' }}
            </BaseButton>
        </template>
        <div class="dialog-form">
            <FieldShell label="Где искать" v-slot="{ control }"
                ><BaseSelect v-model="fieldScope" :options="scopes" v-bind="control"
            /></FieldShell>
            <FieldShell label="Поле" v-slot="{ control }">
                <BaseSelect
                    v-model="selectedField"
                    v-bind="control"
                    :options="[
                        { value: 'any', label: 'Без фильтра' },
                        ...fields.map((field) => ({ value: String(field.id), label: field.name })),
                    ]"
                    @update:model-value="clearValues"
                />
            </FieldShell>
            <div v-if="range" class="field-range">
                <TextField
                    v-model="fieldMin"
                    label="От"
                    :type="selected?.kind === 'date' ? 'date' : 'text'"
                    :inputmode="selected?.kind === 'number' ? 'decimal' : undefined"
                    maxlength="50"
                    @update:model-value="valueError = undefined"
                />
                <TextField
                    v-model="fieldMax"
                    label="До"
                    :type="selected?.kind === 'date' ? 'date' : 'text'"
                    :inputmode="selected?.kind === 'number' ? 'decimal' : undefined"
                    maxlength="50"
                    @update:model-value="valueError = undefined"
                />
            </div>
            <FieldShell
                v-else-if="selected?.kind === 'select' || selected?.kind === 'boolean'"
                label="Значение"
                v-slot="{ control }"
            >
                <BaseSelect
                    :model-value="selectedFieldValue ? 'value:' + selectedFieldValue : 'any'"
                    v-bind="control"
                    :options="choices"
                    @update:model-value="fieldValue = $event === 'any' ? '' : $event.slice(6)"
                />
            </FieldShell>
            <TextField
                v-else-if="selected"
                v-model="fieldValue"
                label="Содержит"
                maxlength="1000"
                placeholder="Любое заполненное"
            />
            <p v-if="fieldError || valueError" class="studio-alert" role="alert">
                {{ translateError((fieldError || valueError)!) }}
            </p>
        </div>
        <template #footer
            ><BaseButton :disabled="Boolean(fieldError)" @click="applyField"
                >Применить</BaseButton
            ></template
        >
    </AppDialog>

    <AppDialog
        v-model="tagOpen"
        title="Фильтр по тегу"
        description="Выбери тег идеи, сценария или материала."
        :error-language="Boolean(tagError)"
        side="right"
    >
        <template #trigger>
            <BaseButton
                variant="secondary"
                :class="{ 'filter-active': query.tagId }"
                @click="openTags"
            >
                <template #leading><TagIcon /></template>{{ scopePrefix[query.tagScope ?? 'idea']
                }}{{ activeTag || 'Тег' }}
            </BaseButton>
        </template>
        <div class="dialog-form">
            <FieldShell label="Где искать" v-slot="{ control }"
                ><BaseSelect v-model="tagScope" :options="scopes" v-bind="control"
            /></FieldShell>
            <FieldShell label="Тег" v-slot="{ control }">
                <BaseSelect
                    v-model="selectedTag"
                    v-bind="control"
                    :options="[
                        { value: 'any', label: 'Все теги' },
                        ...tags.map((tag) => ({ value: String(tag.id), label: tag.name })),
                    ]"
                />
            </FieldShell>
            <p v-if="tagError" class="studio-alert" role="alert">{{ translateError(tagError) }}</p>
        </div>
        <template #footer
            ><BaseButton :disabled="Boolean(tagError)" @click="applyTag"
                >Применить</BaseButton
            ></template
        >
    </AppDialog>
</template>
