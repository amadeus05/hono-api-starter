import { createRouter, createWebHistory } from 'vue-router';
import { startPageLoading } from '../composables/usePageLoader';
import { toast } from '../composables/useToast';
import { Routes } from './routes';

const ItemFormView = () => import('../views/ItemFormView.vue');

export const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
        { path: '/', redirect: { name: Routes.items } },
        {
            path: '/items', name: Routes.items, component: () => import('../views/ItemListView.vue'),
            meta: { title: 'Записи' },
        },
        {
            path: '/items/new', name: Routes.createItem, component: ItemFormView, props: { itemId: null },
            meta: { title: 'Новая запись' },
        },
        {
            path: '/items/:id/edit', name: Routes.editItem, component: ItemFormView,
            props: (route) => ({ itemId: String(route.params.id) }),
            meta: { title: 'Редактирование записи' },
        },
        {
            path: '/components', name: Routes.components, component: () => import('../views/ComponentsView.vue'),
            meta: { title: 'Компоненты' },
        },
        {
            path: '/:pathMatch(.*)*', name: Routes.notFound, component: () => import('../views/NotFoundView.vue'),
            meta: { title: 'Страница не найдена' },
        },
    ],
    scrollBehavior(to, from, savedPosition) {
        if (savedPosition) return savedPosition;
        return to.path !== from.path ? { top: 0 } : false;
    },
});

const pending = new WeakMap<object, () => void>();
let active: (() => void) | undefined;

router.beforeEach((to, from) => {
    if (to.path === from.path) return;
    const previous = active;
    active = startPageLoading();
    pending.set(to, active);
    previous?.();
});

function stopNavigation(to: object) {
    const stop = pending.get(to);
    stop?.();
    pending.delete(to);
    if (active === stop) active = undefined;
}

router.afterEach((to, _from, failure) => {
    stopNavigation(to);
    if (!failure) document.title = String(to.meta.title || 'Рабочее пространство') + ' · Forma';
});

router.onError((_error, to) => {
    stopNavigation(to);
    toast.error('Страница не загрузилась', 'Попробуйте открыть её снова.');
});
