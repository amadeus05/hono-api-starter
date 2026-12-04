<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Save, Trash2, TriangleAlert } from '@lucide/vue';
import { itemsApi } from '../api/itemsApi';
import { categories, itemStatuses, statusLabels } from '../models/Item.model';
import { useItemForm } from '../composables/useItemForm';
import { toast } from '../composables/useToast';
import { Routes } from '../router/routes';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseSelect from '../components/ui/BaseSelect.vue';
import FieldShell from '../components/ui/FieldShell.vue';
import TextField from '../components/ui/TextField.vue';
import AppDialog from '../components/ui/AppDialog.vue';
import EmptyState from '../components/ui/EmptyState.vue';

const props = defineProps<{ itemId: string | null }>();
const route = useRoute();
const router = useRouter();
const back = computed(() => ({ name: Routes.items, query: route.query }));
const { form, isEdit, ready, loading, saving, error, errors, loadError, load, save, clearError } = useItemForm(() => props.itemId);

const categoryOptions = categories.map((category) => ({ value: category, label: category }));
const statusOptions = itemStatuses.map((status) => ({ value: status, label: statusLabels[status] }));
const formElement = ref<HTMLFormElement>();
const deleteOpen = ref(false);
const deleting = ref(false);
const deletionError = ref('');

const visibleFields = ['title', 'description', 'category', 'status'];
const formMessages = computed(() => [
    ...(error.value ? [error.value] : []),
    ...Object.entries(errors.value).filter(([field]) => !visibleFields.includes(field)).flatMap(([, messages]) => messages),
]);

async function submit() {
    if (deleting.value) return;
    const item = await save();
    if (item) {
        toast.success(isEdit.value ? 'Изменения сохранены' : 'Запись создана', item.title);
        await router.push(back.value);
        return;
    }

    const first = visibleFields.find((field) => errors.value[field]?.length);
    if (!first) return;
    await nextTick();
    formElement.value?.querySelector<HTMLElement>('[data-field="' + first + '"]')?.focus();
}


async function remove() {
    const id = props.itemId;
    if (!id || deleting.value || saving.value) return;
    deleting.value = true;
    deletionError.value = '';
    try {
        await itemsApi.delete(id);
        toast.success('Запись удалена');
        if (route.name === Routes.editItem && props.itemId === id) {
            deleteOpen.value = false;
            await router.push(back.value);
        }
    } catch (failure) {
        deletionError.value = failure instanceof Error ? failure.message : 'Не удалось удалить запись.';
        toast.error(deletionError.value);
    } finally {
        deleting.value = false;
    }
}
</script>

<template>
    <div class="page form-page">
        <BaseButton variant="ghost" size="sm" class="back-link" :to="back">
            <template #leading><ArrowLeft /></template>К записям
        </BaseButton>
        <header class="page-heading">
            <div>
                <h1>{{ isEdit ? 'Редактировать запись' : 'Новая запись' }}</h1>
                <p>{{ isEdit ? 'Обновите название, описание или статус.' : 'Добавьте запись в рабочий каталог.' }}</p>
            </div>
        </header>

        <section class="surface form-surface" :aria-busy="loading || saving">
            <div v-if="loading" class="form-skeleton" aria-hidden="true"><span /><span /><span /></div>
            <EmptyState v-else-if="!ready" title="Запись не открылась" :description="loadError">
                <template #icon><TriangleAlert :size="22" /></template>
                <BaseButton variant="secondary" @click="load">Загрузить снова</BaseButton>
            </EmptyState>
            <form v-else ref="formElement" novalidate @submit.prevent="submit">
                <fieldset class="form-fields" :disabled="saving || deleting">
                    <TextField v-model="form.title" name="title" label="Название" placeholder="Например, план публикаций"
                        :errors="errors.title" autocomplete="off" required @update:model-value="clearError('title')" />
                    <div class="form-grid">
                        <FieldShell name="category" label="Категория" :errors="errors.category" v-slot="{ control }">
                            <BaseSelect v-model="form.category" :options="categoryOptions"
                                placeholder="Выберите категорию" v-bind="control" aria-required="true"
                                :disabled="saving || deleting" @update:model-value="clearError('category')" />
                        </FieldShell>
                        <FieldShell name="status" label="Статус" :errors="errors.status" v-slot="{ control }">
                            <BaseSelect v-model="form.status" :options="statusOptions" v-bind="control"
                                :disabled="saving || deleting" @update:model-value="clearError('status')" />
                        </FieldShell>
                    </div>
                    <TextField v-model="form.description" name="description" label="Описание" multiline rows="5"
                        placeholder="Коротко опишите, о чём эта запись"
                        :errors="errors.description" @update:model-value="clearError('description')" />
                    <ul v-if="formMessages.length" class="form-alert" role="alert">
                        <li v-for="(message, index) in formMessages" :key="index">{{ message }}</li>
                    </ul>
                </fieldset>
                <footer class="form-footer">
                    <AppDialog v-if="isEdit" v-model="deleteOpen" title="Удалить запись?" :busy="deleting"
                        :description="'Запись «' + form.title + '» будет удалена из каталога.'">
                        <template #trigger>
                            <BaseButton variant="ghost" class="delete-button" :disabled="saving || deleting"
                                @click="deletionError = ''">
                                <template #leading><Trash2 /></template>Удалить
                            </BaseButton>
                        </template>
                        <ul v-if="deletionError" class="form-alert" role="alert"><li>{{ deletionError }}</li></ul>
                        <template #footer>
                            <BaseButton variant="secondary" :disabled="deleting" @click="deleteOpen = false">Отмена</BaseButton>
                            <BaseButton variant="danger" :loading="deleting" @click="remove">Удалить запись</BaseButton>
                        </template>
                    </AppDialog>
                    <div class="form-actions">
                        <BaseButton variant="secondary" :to="back" :disabled="deleting">Отмена</BaseButton>
                        <BaseButton type="submit" :loading="saving" :disabled="deleting">
                            <template #leading><Save /></template>{{ isEdit ? 'Сохранить' : 'Создать запись' }}
                        </BaseButton>
                    </div>
                </footer>
            </form>
        </section>

    </div>
</template>
