<script setup lang="ts">
import { ref } from 'vue';
import { Check, CircleAlert, Info, PanelRightOpen, TriangleAlert } from '@lucide/vue';
import { withPageLoading } from '../composables/usePageLoader';
import { toast } from '../composables/useToast';
import BaseButton from '../components/ui/BaseButton.vue';
import AppDialog from '../components/ui/AppDialog.vue';
import BaseSelect from '../components/ui/BaseSelect.vue';
import FieldShell from '../components/ui/FieldShell.vue';
import TextField from '../components/ui/TextField.vue';

const drawer = ref(false);
const loadingPreview = ref(false);
const title = ref('');
const priority = ref('normal');

async function previewLoader() {
    if (loadingPreview.value) return;
    loadingPreview.value = true;
    try {
        await withPageLoading(() => new Promise((resolve) => setTimeout(resolve, 1300)));
    } finally {
        loadingPreview.value = false;
    }
}
</script>

<template>
    <div class="page components-page">
        <header class="page-heading">
            <div><h1>Компоненты</h1><p>Проверьте общие элементы интерфейса и их состояния.</p></div>
        </header>

        <div class="component-grid">
            <section class="surface component-panel">
                <div class="panel-heading"><h2>Уведомления</h2><p>Нажмите кнопку, чтобы увидеть уведомление.</p></div>
                <div class="notification-buttons">
                    <BaseButton variant="secondary" @click="toast.success('Запись сохранена', 'Изменения уже доступны в каталоге.')">
                        <template #leading><Check class="type-success" /></template>Успех
                    </BaseButton>
                    <BaseButton variant="secondary" @click="toast.warning('Есть несохранённые изменения', 'Сохраните черновик перед выходом.')">
                        <template #leading><TriangleAlert class="type-warning" /></template>Предупреждение
                    </BaseButton>
                    <BaseButton variant="secondary" @click="toast.error('Не удалось сохранить', 'Проверьте подключение и попробуйте снова.')">
                        <template #leading><CircleAlert class="type-error" /></template>Ошибка
                    </BaseButton>
                    <BaseButton variant="secondary" @click="toast.info('Список обновлён', 'Загружены последние данные.')">
                        <template #leading><Info class="type-info" /></template>Информация
                    </BaseButton>
                </div>
            </section>

            <section class="surface component-panel">
                <div class="panel-heading"><h2>Загрузка и панели</h2><p>Прелоадер в шапке и выезжающая панель.</p></div>
                <div class="component-actions">
                    <BaseButton :loading="loadingPreview" @click="previewLoader">Показать загрузку</BaseButton>
                    <AppDialog v-model="drawer" title="Настройки отображения"
                        description="Проверьте, как селект открывается внутри панели." side="right">
                        <template #trigger>
                            <BaseButton variant="secondary"><template #leading><PanelRightOpen /></template>Открыть панель</BaseButton>
                        </template>
                        <FieldShell label="Приоритет" v-slot="{ control }">
                            <BaseSelect v-model="priority" v-bind="control"
                                :options="[{ value: 'normal', label: 'Обычный' }, { value: 'important', label: 'Высокий' }]" />
                        </FieldShell>
                        <template #footer><BaseButton @click="drawer = false">Готово</BaseButton></template>
                    </AppDialog>
                </div>
            </section>

            <section class="surface component-panel component-panel--wide">
                <div class="panel-heading"><h2>Поля формы</h2><p>Подписи, подсказки и ошибки используют общий стиль.</p></div>
                <div class="form-grid">
                    <TextField v-model="title" label="Название" placeholder="Введите название" hint="Отображается в списке." />
                    <TextField :model-value="''" label="Обязательное поле" placeholder="Введите значение" :errors="['Заполните поле.']" />
                </div>
            </section>
        </div>
    </div>
</template>
