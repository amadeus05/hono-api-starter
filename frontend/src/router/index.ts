import { createRouter, createWebHistory } from 'vue-router';
import { startPageLoading } from '../composables/usePageLoader';
import { toast } from '../composables/useToast';
import { Routes } from './routes';

const catalog = () => import('../views/MetadataCatalogView.vue');

export const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
        {
            path: '/login',
            name: Routes.login,
            component: () => import('../views/LoginView.vue'),
            meta: { title: 'Вход' },
        },
        {
            path: '/',
            name: Routes.dashboard,
            component: () => import('../views/StudioDashboardView.vue'),
            meta: { title: 'Аналитика' },
            beforeEnter: ({ query }) =>
                Object.keys(query).length ? { name: Routes.library, query, replace: true } : true,
        },
        {
            path: '/ideas',
            name: Routes.library,
            component: () => import('../views/IdeaLibraryView.vue'),
            meta: { title: 'Библиотека идей' },
        },
        {
            path: '/ideas/:id',
            name: Routes.idea,
            component: () => import('../views/IdeaDetailView.vue'),
            meta: { title: 'Идея' },
        },
        {
            path: '/tags',
            name: Routes.tags,
            component: catalog,
            props: { kind: 'tags' },
            meta: { title: 'Теги' },
        },
        {
            path: '/fields',
            name: Routes.fields,
            component: catalog,
            props: { kind: 'fields' },
            meta: { title: 'Кастомные поля' },
        },
        {
            path: '/:pathMatch(.*)*',
            name: Routes.notFound,
            component: () => import('../views/NotFoundView.vue'),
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
    if (!failure) document.title = String(to.meta.title) + ' · What If Studio';
});

router.onError((_error, to) => {
    stopNavigation(to);
    toast.error({ code: 'PAGE_LOAD_FAILED' });
});
