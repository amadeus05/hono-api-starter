<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { Layers, List, Tag as TagIcon, Trash2 } from '@lucide/vue';
import type { ErrorText } from '../../api/http';
import type { MetadataApi } from '../../api/metadataApi';
import { ideaEditSchema } from '../../composables/useIdeaForm';
import { toast } from '../../composables/useToast';
import { describeError, translateError } from '../../format/apiErrors';
import {
    replaceAssignedTag,
    maxIdeaTitleVariants,
    titleKey,
    type FieldChanges,
    type Idea,
    type IdeaEdit,
    type IdeaUpdate,
    type Tag,
} from '../../models/Idea.model';
import { apiFieldErrors, useFormErrors, zodErrors } from '../../validation/errors';
import FieldsDrawer from '../metadata/FieldsDrawer.vue';
import TagsDrawer from '../metadata/TagsDrawer.vue';
import AppDialog from '../ui/AppDialog.vue';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import TextField from '../ui/TextField.vue';
import IdeaFormFields from './IdeaFormFields.vue';
import IdeaTitleVariants from './IdeaTitleVariants.vue';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
    idea: Idea;
    api: MetadataApi;
    update: (changes: IdeaUpdate) => Promise<Idea>;
    remove: () => Promise<void>;
}>();
const emit = defineEmits<{
    updated: [idea: Idea];
    tagChanged: [id: number, tag?: Tag];
    fieldsDeleted: [ids: number[]];
}>();
const tagsOpen = ref(false);
const titlesOpen = ref(false);
const fieldsOpen = ref(false);
const deleteOpen = ref(false);
const saving = ref(false);
const requestError = ref<ErrorText>();
const { issues, errors, clearError } = useFormErrors();
const error = computed(() =>
    requestError.value ? translateError(requestError.value) : errors.value.root?.[0],
);
const formId = useId();
const element = ref<HTMLFormElement>();
const fields = computed(() => props.idea.fields ?? {});
const variantsError = computed(
    () =>
        Object.entries(errors.value).find(
            ([field]) => field === 'titleVariants' || field.startsWith('titleVariants.'),
        )?.[1][0],
);

function formValues({ workingTitle, premise, status, notes }: Idea): IdeaEdit {
    return { workingTitle, premise, status, notes };
}

let initial = formValues(props.idea);
let initialTitles = props.idea.titleVariants ?? [];
const form = ref({ ...initial });
const titleVariants = ref([...initialTitles]);

watch(open, (visible) => {
    if (!visible) return;
    initial = formValues(props.idea);
    initialTitles = props.idea.titleVariants ?? [];
    form.value = { ...initial };
    titleVariants.value = [...initialTitles];
    titlesOpen.value = tagsOpen.value = fieldsOpen.value = deleteOpen.value = false;
    requestError.value = undefined;
    issues.value = {};
});

function applyTitles(workingTitle: string, variants: string[]) {
    form.value.workingTitle = workingTitle;
    titleVariants.value = variants;
    clearError('workingTitle');
    for (const field of Object.keys(issues.value)) {
        if (field === 'titleVariants' || field.startsWith('titleVariants.')) clearError(field);
    }
}

async function focusError() {
    const first = Object.keys(errors.value)[0];
    await nextTick();
    if (first)
        element.value
            ?.querySelector<HTMLElement>('[data-field="' + CSS.escape(first) + '"]')
            ?.focus();
}

async function submit() {
    if (saving.value) return;
    requestError.value = undefined;
    const parsed = ideaEditSchema.safeParse(form.value);
    issues.value = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!parsed.success) return focusError();

    const data = parsed.data;
    const changes = Object.fromEntries(
        Object.entries(data).filter(([name, value]) => {
            const key = name as keyof IdeaEdit;
            return initial[key] !== form.value[key] && initial[key] !== value;
        }),
    ) as IdeaUpdate;
    if (
        changes.workingTitle !== undefined ||
        titleVariants.value.length !== initialTitles.length ||
        titleVariants.value.some((title, index) => title !== initialTitles[index])
    ) {
        const main = titleKey(data.workingTitle);
        const variants = titleVariants.value.filter((title) => titleKey(title) !== main);
        const previous = titleKey(initial.workingTitle);
        if (main !== previous && !variants.some((title) => titleKey(title) === previous)) {
            variants.push(initial.workingTitle);
        }
        if (variants.length > maxIdeaTitleVariants) {
            issues.value.titleVariants = [
                { code: 'TITLE_VARIANTS_LIMIT', params: { max: maxIdeaTitleVariants } },
            ];
            return focusError();
        }
        changes.titleVariants = variants;
    }
    if (!Object.keys(changes).length) {
        open.value = false;
        return;
    }

    saving.value = true;
    try {
        const saved = await props.update(changes);
        emit('updated', saved);
        open.value = false;
        toast.success('Идея обновлена', saved.workingTitle);
    } catch (failure) {
        issues.value = apiFieldErrors(failure);
        if (!Object.keys(issues.value).length)
            requestError.value = describeError(failure, 'SAVE_FAILED');
    } finally {
        saving.value = false;
    }
    await focusError();
}

async function applyTags(ids: number[]) {
    emit('updated', await props.api.setIdeaTags(props.idea.id, ids));
}

async function applyFields(changes: FieldChanges) {
    emit('updated', await props.api.setIdeaFields(props.idea.id, changes));
    if (changes.deletedFieldIds.length) emit('fieldsDeleted', changes.deletedFieldIds);
}

function updateTag(id: number, updated?: Tag) {
    emit('updated', {
        ...props.idea,
        tags: replaceAssignedTag(props.idea.tags, id, updated),
    });
    emit('tagChanged', id, updated);
}
</script>

<template>
    <AppDialog
        v-model="open"
        title="Редактировать идею"
        description="Название, задумка, этап и заметки."
        :busy="saving"
        :error-language="Boolean(error || Object.keys(errors).length)"
    >
        <form :id="formId" ref="element" class="dialog-form" novalidate @submit.prevent="submit">
            <IdeaFormFields :form="form" :errors="errors" :disabled="saving" @change="clearError">
                <template #after-title>
                    <div class="idea-title-options">
                        <IdeaTitleVariants
                            v-model="titlesOpen"
                            :working-title="form.workingTitle"
                            :saved-title="initial.workingTitle"
                            :variants="titleVariants"
                            @apply="applyTitles"
                        >
                            <template #trigger>
                                <BaseButton
                                    variant="secondary"
                                    size="sm"
                                    :disabled="saving"
                                    aria-label="Варианты названия"
                                    data-field="titleVariants"
                                >
                                    <template #leading><List /></template>Варианты названия<span
                                        v-if="titleVariants.length"
                                    >
                                        · {{ titleVariants.length }}</span
                                    >
                                </BaseButton>
                            </template>
                        </IdeaTitleVariants>
                        <p v-if="variantsError" class="studio-alert" role="alert">
                            {{ variantsError }}
                        </p>
                    </div>
                </template>
            </IdeaFormFields>
            <TextField
                v-model="form.notes"
                name="notes"
                label="Заметки"
                multiline
                rows="3"
                maxlength="5000"
                placeholder="Детали для себя"
                :errors="errors.notes"
                :disabled="saving"
                @update:model-value="clearError('notes')"
            />
            <div class="idea-edit-metadata" role="group" aria-label="Теги и поля идеи">
                <TagsDrawer
                    v-model="tagsOpen"
                    title="Теги идеи"
                    :assigned="idea.tags"
                    :api="api"
                    :apply="applyTags"
                    @tag-changed="updateTag"
                >
                    <template #trigger>
                        <BaseButton variant="secondary" :disabled="saving"
                            ><template #leading><TagIcon /></template>Теги</BaseButton
                        >
                    </template>
                </TagsDrawer>
                <FieldsDrawer
                    v-model="fieldsOpen"
                    title="Поля идеи"
                    :values="fields"
                    :list="api.listFields"
                    :apply="applyFields"
                >
                    <template #trigger>
                        <BaseButton variant="secondary" :disabled="saving"
                            ><template #leading><Layers /></template>Поля</BaseButton
                        >
                    </template>
                </FieldsDrawer>
            </div>
            <p v-if="error || errors.root?.[0]" class="studio-alert" role="alert">
                {{ error || errors.root?.[0] }}
            </p>
        </form>
        <ConfirmDialog
            v-model="deleteOpen"
            title="Удалить идею?"
            :description="
                'Идея «' + idea.workingTitle + '», её сценарии и материалы будут удалены.'
            "
            confirm-label="Удалить идею"
            failure-message="Не удалось удалить идею."
            :action="remove"
        />
        <template #footer>
            <div class="idea-edit-delete">
                <BaseButton
                    variant="ghost"
                    size="sm"
                    icon-only
                    aria-label="Удалить идею"
                    :disabled="saving"
                    @click="deleteOpen = true"
                >
                    <template #leading><Trash2 /></template>
                </BaseButton>
            </div>
            <BaseButton variant="secondary" :disabled="saving" @click="open = false"
                >Отмена</BaseButton
            >
            <BaseButton type="submit" :form="formId" :loading="saving">Сохранить</BaseButton>
        </template>
    </AppDialog>
</template>

<style scoped>
.idea-title-options {
    display: grid;
    justify-items: start;
    gap: 6px;
}

.idea-edit-metadata {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.idea-edit-delete {
    margin-inline-end: auto;
    align-self: center;
}
</style>
