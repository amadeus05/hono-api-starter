import { ApiError, demoClient, liveClient, request, stages } from './client.js';
import { icon } from './icons.js';
import { createFieldUI, metadataScopePicker } from './fields.js';
import { mountAttachments } from './attachments.js';
import { mountAnimations } from './animations.js';

const ui = await import('/studio/assets/legacy-ui.js').catch(() => null);
const enhanceControls = ui?.enhanceControls ?? (() => {});
ui?.installLegacyTheme();

function useSharedPicker(trigger, menu, { options, ...settings }) {
    if (!ui?.mountLegacySelect) return false;
    const host = document.createElement('div');
    trigger.replaceWith(host);
    menu?.remove();
    ui.mountLegacySelect(host, {
        ...settings,
        options: Object.entries(options).map(([value, label]) => ({ value, label })),
    });
    return true;
}

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const date = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' });
const integer = new Intl.NumberFormat('ru');
const plural = new Intl.PluralRules('ru');
const wordForms = { one: 'слово', few: 'слова', many: 'слов', other: 'слова' };
const tokenKey = 'what-if-token';
const demo = demoClient();
let client = demo;
let user = null;
let idea = null;
let variants = [];
let editor = null;
let history = [];
let historyOpen = false;
let materialsOpen = false;
let loadId = 0;
let searchTimer;
let toastTimer;
let dialogRevision = 0;
const pageSizes = [6, 15, 30, 60];
const sortOrders = {
    updatedAt: 'По обновлению',
    createdAt: 'По созданию',
    workingTitle: 'По названию',
};
const filters = {
    search: '',
    status: '',
    tag: null,
    field: null,
    order: 'updatedAt',
    page: 1,
    perPage: 15,
    view: 'grid',
};
const tagColors = {
    violet: 'Фиолетовый',
    blue: 'Синий',
    green: 'Зелёный',
    orange: 'Оранжевый',
    pink: 'Розовый',
    gray: 'Серый',
};

const navigation = [
    ['', 'Все идеи', 'library'],
    ['inbox', stages.inbox, 'inbox'],
    ['writing', stages.writing, 'pen'],
    ['ready', stages.ready, 'check'],
    ['producing', stages.producing, 'film'],
    ['published', stages.published, 'check'],
];
const motifs = ['bulb', 'orbit', 'wave', 'clock', 'layers', 'spark'];
const escape = (value = '') =>
    String(value).replace(
        /[&<>"']/g,
        (char) =>
            ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            })[char],
    );
const button = (action, label, glyph, extra = '') =>
    `<button type="button" class="button ${extra}" data-action="${action}">${glyph ? icon(glyph, 18) : ''}<span class="control-label">${label}</span></button>`;
const stage = (status) =>
    `<span class="stage stage-${status}"><span></span><span class="control-label">${stages[status]}</span></span>`;
const formatDate = (value) => date.format(new Date(value)).replace('.', '');

function message(error) {
    if (error?.data?.code === 'FIELD_NAME_CONFLICT') return 'Поле с таким названием уже есть.';
    if (error?.data?.code === 'FIELD_IN_USE')
        return 'Поле используется в других идеях или материалах. Их значения должны подходить к новому типу или списку.';
    if (error?.data?.code === 'INVALID_FIELD_VALUE')
        return 'Значение не подходит для выбранного поля.';
    if (error?.data?.code === 'TAG_NAME_CONFLICT') return 'Тег с таким названием уже есть.';
    if (error instanceof ApiError && error.status === 401)
        return 'Сессия недействительна. Войдите снова.';
    if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.data.code === 'REVISION_CONFLICT'
    )
        return 'Черновик уже изменился. Сравни его со свежей редакцией.';
    return error?.message || 'Попробуйте ещё раз.';
}

function notify(text, kind = 'info') {
    if (ui?.notify) return ui.notify(text, kind);
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.classList.add('visible');
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 3500);
}

function navButton([status, name, glyph]) {
    const current = !idea && status === filters.status;
    return `<button type="button" class="nav-link${current ? ' selected' : ''}" data-action="filter" data-status="${status}" ${current ? 'aria-current="page"' : ''}>${icon(glyph, 19)}<span>${name}</span></button>`;
}

function shell() {
    return `<div class="frame">
        <aside class="sidebar" id="sidebar" aria-label="Навигация">
            <button class="brand" data-action="library" aria-label="What If Studio, библиотека">
                <img src="/workspace/mark.svg" alt="" width="38" height="38" />
                <span><strong>what if<span class="brand-dot">.</span></strong><span class="brand-sub">S T U D I O</span></span>
            </button>
            ${button('new-idea', 'Новая идея', 'plus', 'primary sidebar-create')}
            <nav class="navigation"><p class="nav-title">Рабочее пространство</p>
                ${navigation.slice(0, 1).map(navButton).join('')}
                <button type="button" class="nav-link" data-action="manage-tags">${icon('tag', 19)}<span>Теги</span></button>
                <button type="button" class="nav-link" data-action="manage-fields">${icon('layers', 19)}<span>Кастомные поля</span></button>
                <p class="nav-title stages-label">Этапы</p>
                ${navigation.slice(1).map(navButton).join('')}
            </nav>
            <div class="sidebar-bottom">
                <div class="sidebar-avatar">${user ? escape(user.name.slice(0, 2).toUpperCase()) : icon('spark', 18)}</div>
                <span><strong>${user ? escape(user.name) : 'Гостевой режим'}</strong><small>${user ? 'Личная студия' : 'Изменения до перезагрузки'}</small></span>
                <button class="icon-button quiet" data-action="${user ? 'logout' : 'login'}" title="${user ? 'Выйти' : 'Войти'}" aria-label="${user ? 'Выйти' : 'Войти'}">${icon('logout', 18)}</button>
            </div>
        </aside>
        <div class="content">
            <header class="topbar">
                <div class="breadcrumbs">
                    <button class="icon-button mobile-menu" data-action="menu" aria-label="Открыть меню" aria-expanded="false">${icon('menu')}</button>
                    <span class="crumb-base">Студия</span>${icon('right', 14)}
                    ${idea ? '<button class="text-button" data-action="library">Библиотека</button>' + icon('right', 14) + '<strong>Идея</strong>' : '<strong>Библиотека</strong>'}
                </div>
                <div class="top-actions">
                    <div class="search-field">${icon('search', 19)}<input id="search" aria-label="Поиск идей" placeholder="Найти идею…" maxlength="100" value="${escape(filters.search)}"/><kbd>Ctrl K</kbd></div>
                    ${user ? `<button class="top-avatar" data-action="logout" title="Выйти" aria-label="Выйти">${escape(user.name.slice(0, 2).toUpperCase())}</button>` : button('login', 'Войти', '', 'login-button')}
                </div>
            </header>
            <main id="main" tabindex="-1"></main>
        </div>
    </div>`;
}

function library() {
    return `<div class="library page">
        <div class="page-heading">
            <div><h1>Библиотека идей</h1><p>От первого «а что, если» до готового мультфильма.</p></div>
            ${button('new-idea', 'Новая идея', 'plus', 'primary page-create')}
        </div>
        <section class="hero" aria-labelledby="hero-title">
            <div class="hero-art"></div>
            <div class="hero-content">
                <div class="hero-label">${icon('spark', 15)} WHAT IF STUDIO</div>
                <h2 id="hero-title">А что, если…</h2>
                <p>Запиши мысль, пока она не улетела.</p>
                ${button('new-idea', 'Записать идею', 'plus', 'secondary hero-button')}
            </div>
        </section>
        <section class="library-section" aria-labelledby="library-title">
            <div class="section-heading">
                <div class="section-title"><h2 id="library-title">${filters.search ? 'Результаты поиска' : filters.status ? stages[filters.status] : 'Все идеи'}</h2><span id="idea-count" class="count" hidden></span></div>
                <div class="library-controls">
                    ${button('filter-fields', filters.field ? (filters.field.query.fieldScope === 'attachment' ? 'Файл · ' : '') + escape(filters.field.name) : 'Поле', 'layers', `tag-filter ${filters.field ? 'tag-filter-active' : 'secondary'}`)}
                    ${button('filter-tags', filters.tag ? (filters.tag.scope === 'attachment' ? 'Файл · ' : '') + escape(filters.tag.name) : 'Тег', 'tag', `tag-filter ${filters.tag ? 'tag-filter-active' : 'secondary'}`)}
                    <div class="sort-picker">
                        <button type="button" class="sort-control" aria-haspopup="listbox" aria-expanded="false" aria-controls="sort-options" aria-labelledby="sort-label sort-value">
                            <span id="sort-label" class="visually-hidden">Сортировка</span>
                            ${icon('sort', 16)}<span id="sort-value">${sortOrders[filters.order]}</span>${icon('chevron', 15)}
                        </button>
                        <div id="sort-options" class="stage-options sort-options" role="listbox" aria-labelledby="sort-label" hidden>
                            ${Object.entries(sortOrders)
                                .map(
                                    ([key, label]) =>
                                        `<button type="button" class="stage-option sort-option" role="option" tabindex="-1" data-sort="${key}" aria-selected="${key === filters.order}"><span>${label}</span>${icon('check', 17)}</button>`,
                                )
                                .join('')}
                        </div>
                    </div>
                    <div class="view-control" aria-label="Вид библиотеки">
                        <button class="icon-button" data-action="view" data-view="grid" aria-label="Плитка" aria-pressed="${filters.view === 'grid'}">${icon('grid', 17)}</button>
                        <button class="icon-button" data-action="view" data-view="list" aria-label="Список" aria-pressed="${filters.view === 'list'}">${icon('list', 18)}</button>
                    </div>
                </div>
            </div>
            <div class="tabs" aria-label="Фильтр по этапу">
                ${navigation.map(([key, name]) => `<button type="button" data-action="filter" data-status="${key}" aria-pressed="${filters.status === key}"><span class="control-label">${name}</span></button>`).join('')}
            </div>
            <div id="ideas" aria-busy="true"><div class="loading">Загружаем идеи…</div></div>
        </section>
    </div>`;
}

function ideaCard(item) {
    const art = (item.id - 1) % motifs.length;
    return `<button class="idea-card" data-action="open-idea" data-id="${item.id}">
        <div class="card-top"><span class="idea-symbol motif-${art}">${icon(motifs[art], 24)}</span>${stage(item.status)}</div>
        <div class="card-text"><h3>${escape(item.workingTitle)}</h3><p>${escape(item.premise || 'Задумка пока без описания.')}</p>
            ${item.tags?.length ? `<div class="tag-chips card-tags">${item.tags.slice(0, 3).map(tagChip).join('')}${item.tags.length > 3 ? `<span class="tag-chip">+${item.tags.length - 3}</span>` : ''}</div>` : ''}
        </div>
        <div class="card-footer"><span>${icon('clock', 15)} ${formatDate(item.updatedAt)}</span><span class="card-open">Открыть ${icon('right', 16)}</span></div>
    </button>`;
}

function tagChip(tag) {
    const color = Object.hasOwn(tagColors, tag.color) ? tag.color : 'gray';
    return `<span class="tag-chip tag-${color}"><span></span>${escape(tag.name)}</span>`;
}

function empty(title, description, action = '', label = '') {
    return `<div class="empty"><span class="idea-symbol motif-0">${icon('spark', 24)}</span><h3>${title}</h3><p>${description}</p>${action ? button(action, label, '', 'secondary') : ''}</div>`;
}

function pagination({ page, perPage }, { total, lastPage }, count) {
    const first = count ? (page - 1) * perPage + 1 : 0;
    const last = count ? first + count - 1 : 0;
    const range =
        first === last ? integer.format(first) : `${integer.format(first)}–${integer.format(last)}`;
    const pages = [1, page - 1, page, page + 1, lastPage]
        .filter(
            (number, index, list) =>
                number >= 1 && number <= lastPage && list.indexOf(number) === index,
        )
        .sort((a, b) => a - b);
    const numbers = pages
        .map(
            (number, index) =>
                `${number - pages[index - 1] > 1 ? '<span class="page-gap" aria-hidden="true">…</span>' : ''}
        <button type="button" class="page-button" data-action="page" data-page="${number}" aria-label="Страница ${number}" ${number === page ? 'aria-current="page"' : ''}>${integer.format(number)}</button>`,
        )
        .join('');
    return `<div class="pagination">
        <p class="page-range">Показано <strong>${range}</strong> из <strong>${integer.format(total)}</strong></p>
        <div class="page-size" role="group" aria-label="Записей на странице">
            <span>На странице</span><div class="page-sizes">
            ${pageSizes.map((size) => `<button type="button" data-action="page-size" data-size="${size}" aria-pressed="${size === perPage}">${size}</button>`).join('')}
            </div>
        </div>
        <nav class="page-nav" aria-label="Страницы идей">
            <button type="button" class="page-button" data-action="page" data-page="${page - 1}" aria-label="Предыдущая страница" ${page <= 1 ? 'disabled' : ''}>${icon('back', 16)}</button>
            ${numbers}
            <button type="button" class="page-button" data-action="page" data-page="${page + 1}" aria-label="Следующая страница" ${page >= lastPage ? 'disabled' : ''}>${icon('right', 16)}</button>
        </nav>
    </div>`;
}

async function refreshLibrary() {
    const region = document.querySelector('#ideas');
    if (!region) return;
    const id = ++loadId;
    const query = {
        page: filters.page,
        perPage: filters.perPage,
        sort_by: filters.order,
        sort_direction: filters.order === 'workingTitle' ? 'asc' : 'desc',
        ...(filters.status && { status: filters.status }),
        ...(filters.tag && { tagId: filters.tag.id, tagScope: filters.tag.scope ?? 'idea' }),
        ...filters.field?.query,
        ...(filters.search.trim() && { search: filters.search.trim() }),
    };
    region.setAttribute('aria-busy', 'true');
    try {
        const { data, meta } = await client.list(query);
        if (id !== loadId || !region.isConnected) return;
        if (filters.page > 1 && !data.length) {
            filters.page = Math.max(1, meta.lastPage);
            return refreshLibrary();
        }
        const count = document.querySelector('#idea-count');
        count.hidden = false;
        count.textContent = integer.format(meta.total);
        const title = document.querySelector('#library-title');
        title.textContent = filters.search
            ? 'Результаты поиска'
            : filters.status
              ? stages[filters.status]
              : 'Все идеи';
        if (!data.length) {
            region.innerHTML =
                filters.search || filters.status || filters.tag || filters.field
                    ? empty(
                          'Идей пока нет',
                          'Попробуй изменить запрос или открыть все идеи.',
                          'clear',
                          'Сбросить фильтры',
                      )
                    : empty(
                          'Место для первой идеи',
                          'Достаточно рабочего названия. Сценарий можно дописать позже.',
                          'new-idea',
                          'Новая идея',
                      );
        } else {
            region.innerHTML = `<div class="cards ${filters.view === 'list' ? 'as-list' : ''}">${data.map(ideaCard).join('')}</div>`;
        }
        region.insertAdjacentHTML('beforeend', pagination(query, meta, data.length));
    } catch (error) {
        if (id === loadId && region.isConnected)
            region.innerHTML = empty(
                'Не удалось загрузить идеи',
                escape(message(error)),
                error.status === 401 ? 'login' : 'retry-library',
                error.status === 401 ? 'Войти' : 'Повторить',
            );
    } finally {
        if (id === loadId) {
            enhanceControls(region);
            region.setAttribute('aria-busy', 'false');
        }
    }
}

function details() {
    return `<div class="page detail-page">
        ${button('library', ideaBackLabel(), 'back', 'back-button')}
        <div class="detail-heading">
            <span class="idea-symbol motif-${(idea.id - 1) % 6}">${icon(motifs[(idea.id - 1) % 6], 29)}</span>
            <div class="detail-title">${stage(idea.status)}<h1>${escape(idea.workingTitle)}</h1><p>${escape(idea.premise || 'Добавь краткую задумку, чтобы к ней было проще вернуться.')}</p>
                ${idea.tags?.length ? `<div class="tag-chips idea-tags" aria-label="Теги идеи">${idea.tags.map(tagChip).join('')}</div>` : ''}
            </div>
            <div class="detail-tools" aria-label="Действия с идеей">
                ${button('edit-idea', 'Редактировать', 'pen', 'secondary detail-tool')}
            </div>
        </div>
        ${idea.notes ? `<details class="idea-notes"><summary>Заметки</summary><p>${escape(idea.notes)}</p></details>` : ''}
        <div class="detail-sections" role="group" aria-label="Разделы идеи">
            <button type="button" data-action="idea-scripts" aria-pressed="${!materialsOpen}">${icon('pen', 16)}<span class="control-label">Сценарии</span></button>
            <button type="button" data-action="idea-materials" aria-pressed="${materialsOpen}">${icon('attachment', 17)}<span class="control-label">Материалы</span></button>
        </div>
        ${
            materialsOpen
                ? '<div id="animations"></div><div id="materials"></div>'
                : `<div class="detail-workspace ${historyOpen && editor ? 'with-history' : ''}">
            <section class="variants" aria-label="Варианты сценария">
                <div class="variant-heading"><h2>Сценарии</h2><button class="icon-button" data-action="new-script" aria-label="Добавить сценарий" title="Добавить сценарий">${icon('plus', 18)}</button></div>
                ${variants.map((item) => `<button class="variant ${item.id === editor?.id ? 'active' : ''}" data-action="select-script" data-id="${item.id}" aria-pressed="${item.id === editor?.id}">${icon('pen', 17)}<span>${escape(item.label)}</span></button>`).join('')}
                ${button('new-script', 'Добавить вариант', 'plus', 'variant-add')}
            </section>
            ${editor ? scriptEditor() : `<section class="editor-panel">${empty('Как начнётся история?', 'Создай первый вариант сценария и запиши первую сцену.', 'new-script', 'Написать сценарий')}</section>`}
            ${historyOpen && editor ? historyMarkup() : ''}
        </div>`
        }
    </div>`;
}

function scriptEditor() {
    return `<section class="editor-panel" aria-labelledby="editor-title">
        <div class="editor-header"><div><h2 id="editor-title">${escape(editor.label)}</h2><div id="save-status" class="save-status" role="status"></div></div>
            <div class="editor-actions">${button('history', 'История', 'history', 'secondary')}${button('snapshot', 'Сохранить версию', 'save', 'primary')}</div>
        </div>
        <div id="editor-notice"></div>
        <textarea id="draft" aria-label="Текст сценария" maxlength="100000" placeholder="Напиши первую сцену…" spellcheck="true">${escape(editor.draft)}</textarea>
        <div class="editor-footer"><span>Автосохранение</span><span id="draft-size">${wordCount(editor.draft)}</span></div>
    </section>`;
}

function historyMarkup() {
    return `<aside class="history" aria-labelledby="history-title"><div class="variant-heading"><h2 id="history-title">История</h2>
        <button class="icon-button" data-action="history" aria-label="Закрыть историю">${icon('close', 18)}</button></div>
        ${history.length ? history.map((item) => `<button class="version-row" data-action="view-version" data-id="${item.id}">${icon('history', 17)}<span><strong>${escape(item.label === 'Before restore' ? 'Перед восстановлением' : item.label)}</strong><small>${formatDate(item.createdAt)}</small></span></button>`).join('') : '<p class="history-empty">Здесь появятся сохранённые версии сценария.</p>'}
    </aside>`;
}

function render() {
    app.innerHTML = shell();
    const main = document.querySelector('#main');
    main.innerHTML = idea ? details() : library();
    enhanceControls(app);
    if (idea && materialsOpen) {
        mountAnimations(main.querySelector('#animations'), {
            client,
            ideaId: idea.id,
            variants,
            currentVariantId: editor?.id,
            escape,
            showDialog,
            enhanceControls,
            notify,
            message,
        });
        mountAttachments(main.querySelector('#materials'), {
            client,
            ideaId: idea.id,
            variants,
            currentVariantId: editor?.id,
            escape,
            showDialog,
            enhanceControls,
            notify,
            message,
            tagChip,
            editTags: (item) => manageTags(item, undefined, 'attachment'),
            editFields: (item) =>
                fieldUI.values(
                    item,
                    () => {
                        render();
                        notify('Поля материала сохранены');
                    },
                    'attachment',
                ),
        });
    } else if (idea) renderSaveStatus();
    else {
        const picker = main.querySelector('.sort-picker');
        bindPicker(
            picker,
            { options: sortOrders, value: filters.order, label: 'Сортировка', sort: true },
            (order) => {
                if (order === filters.order) return;
                filters.order = order;
                filters.page = 1;
                const sortLabel = picker.querySelector('#sort-value');
                if (sortLabel) sortLabel.textContent = sortOrders[order];
                void refreshLibrary();
            },
        );
        void refreshLibrary();
    }
}

function newEditor(item) {
    return {
        id: item.id,
        ideaId: idea.id,
        label: item.label,
        revision: item.revision,
        draft: item.draftText,
        saved: item.draftText,
        timer: null,
        pending: null,
        conflict: null,
        error: null,
    };
}

function wordCount(text) {
    const count = text.trim() ? text.trim().split(/\s+/u).length : 0;
    return `${integer.format(count)} ${wordForms[plural.select(count)]}`;
}

function renderSaveStatus() {
    const status = document.querySelector('#save-status');
    const notice = document.querySelector('#editor-notice');
    if (!status || !editor) return;
    const { conflict, error, pending, draft, saved } = editor;
    const changed = draft !== saved;
    status.innerHTML = conflict
        ? `${icon('alert', 14)} Конфликт версий`
        : error
          ? `${icon('alert', 14)} Не сохранено`
          : pending
            ? 'Сохраняем…'
            : changed
              ? 'Есть изменения…'
              : `${icon('check', 14)} Сохранено`;
    status.classList.toggle('warning', Boolean(error || conflict));
    notice.innerHTML = conflict
        ? `<div class="editor-notice"><span>На сервере есть свежий черновик. Твой текст остался в редакторе.</span>${button('compare', 'Сравнить', '', 'secondary')}</div>`
        : error
          ? `<div class="editor-notice"><span>${escape(message(error))}</span>${button(error.status === 401 ? 'login' : 'retry-save', error.status === 401 ? 'Войти' : 'Повторить', '', 'secondary')}</div>`
          : '';
    enhanceControls(notice);
}

async function save(entry = editor) {
    if (!entry || entry.conflict) return false;
    clearTimeout(entry.timer);
    if (entry.pending) await entry.pending;
    if (entry.conflict) return false;
    if (entry.draft === entry.saved) return true;
    if (entry.pending) return save(entry);
    const body = entry.draft;
    entry.error = null;
    entry.pending = (async () => {
        try {
            const result = await client.save(entry.ideaId, entry.id, {
                draftText: body,
                revision: entry.revision,
            });
            entry.revision = result.revision;
            entry.saved = result.draftText;
        } catch (error) {
            if (error.status === 409) entry.conflict = error;
            else entry.error = error;
        } finally {
            entry.pending = null;
            if (editor === entry) renderSaveStatus();
        }
    })();
    if (editor === entry) renderSaveStatus();
    await entry.pending;
    if (entry.error || entry.conflict) return false;
    return entry.draft === entry.saved || save(entry);
}

async function readyToLeave() {
    if (editor && editor.draft !== editor.saved && !(await save(editor))) {
        notify('Черновик ещё не сохранён. Разреши конфликт или повтори сохранение.');
        return false;
    }
    return true;
}

function readIdeaLocation() {
    const params = new URL(window.location.href).searchParams;
    const id = (key) => {
        const value = Number(params.get(key));
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    };
    return {
        ideaId: id('idea'),
        scriptId: id('script'),
        materials: params.get('view') === 'materials',
        history: params.get('versions') === '1',
        guest: params.get('demo') === '1',
    };
}

function returnToStudio() {
    const destination = new URL(window.location.href).searchParams.get('returnTo');
    if (destination && /^\/studio\/(?:ideas\/\d+)?(?:\?|$)/.test(destination)) return destination;
}

function ideaBackLabel() {
    const destination = returnToStudio();
    if (!destination?.startsWith('/studio/ideas/')) return 'Библиотека';
    return new URL(destination, window.location.origin).searchParams.get('view') === 'materials'
        ? 'К материалам'
        : 'К сценариям';
}

async function backToLibrary() {
    const destination = returnToStudio();
    if (idea && destination) {
        if (await readyToLeave()) window.location.assign(destination);
        return;
    }
    await viewLibrary('', true);
}

function saveIdeaLocation(method = 'replaceState') {
    const url = new URL(window.location.href);
    for (const key of ['idea', 'script', 'view', 'versions', 'demo']) url.searchParams.delete(key);
    if (idea) {
        url.searchParams.set('idea', idea.id);
        if (editor) url.searchParams.set('script', editor.id);
        if (materialsOpen) url.searchParams.set('view', 'materials');
        if (historyOpen) url.searchParams.set('versions', '1');
        if (!user) url.searchParams.set('demo', '1');
    }
    if (url.href !== window.location.href) window.history[method](null, '', url);
}

async function viewLibrary(status = filters.status, clearSearch = false, navigation = 'pushState') {
    if (!(await readyToLeave())) return false;
    ++loadId;
    clearTimeout(searchTimer);
    idea = null;
    editor = null;
    historyOpen = false;
    materialsOpen = false;
    filters.status = status;
    filters.page = 1;
    if (clearSearch) {
        filters.search = '';
        filters.tag = null;
        filters.field = null;
    }
    saveIdeaLocation(navigation);
    render();
    return true;
}

async function openIdea(id, location = {}, navigation = 'pushState') {
    if (!(await readyToLeave())) return false;
    const stamp = ++loadId;
    const [item, scripts] = await Promise.all([client.idea(id), client.scripts(id)]);
    if (stamp !== loadId) return false;
    const selected = scripts.data.find((item) => item.id === location.scriptId) || scripts.data[0];
    const versions =
        location.history && selected
            ? await client.versions(id, selected.id).catch(() => null)
            : null;
    if (stamp !== loadId) return false;
    idea = item;
    variants = scripts.data;
    editor = selected ? newEditor(selected) : null;
    historyOpen = Boolean(versions);
    history = versions?.data || [];
    materialsOpen = Boolean(location.materials);
    saveIdeaLocation(navigation);
    render();
    document.querySelector('#main').focus({ preventScroll: navigation === 'replaceState' });
    return true;
}

async function restoreIdeaLocation() {
    const location = readIdeaLocation();
    if (!location.ideaId || (location.guest && user)) {
        if (!(await viewLibrary(filters.status, false, 'replaceState'))) saveIdeaLocation();
        return;
    }
    if (!location.guest && !user) {
        render();
        authForm();
        return;
    }
    try {
        if (!(await openIdea(location.ideaId, location, 'replaceState'))) saveIdeaLocation();
        else {
            const url = new URL(window.location.href);
            if (url.searchParams.get('edit') === '1') {
                url.searchParams.delete('edit');
                window.history.replaceState(null, '', url);
                ideaForm(idea);
            }
        }
    } catch (error) {
        if (error.status === 401) {
            render();
            authForm();
            return;
        }
        if (error.status === 404) {
            await viewLibrary(filters.status, false, 'replaceState');
            notify('Эта идея больше недоступна.');
        } else {
            app.innerHTML = shell();
            document.querySelector('#main').innerHTML =
                `<div class="page">${empty('Не удалось открыть идею', escape(message(error)), 'retry-idea-location', 'Повторить')}</div>`;
        }
    }
}

async function selectScript(id) {
    if (editor?.id === id || !(await readyToLeave())) return;
    const ideaId = idea.id;
    const stamp = ++loadId;
    const [variant, versions] = await Promise.all([
        client.script(ideaId, id),
        historyOpen ? client.versions(ideaId, id) : null,
    ]);
    if (stamp !== loadId || idea?.id !== ideaId) return;
    editor = newEditor(variant);
    if (versions) history = versions.data;
    saveIdeaLocation('pushState');
    render();
    document.querySelector('#draft').focus();
}

window.addEventListener('beforeunload', (event) => {
    if (editor && editor.draft !== editor.saved) event.preventDefault();
});
window.addEventListener('popstate', () => void restoreIdeaLocation());

function closeDialog() {
    ++dialogRevision;
    dialog.close();
    dialog.classList.remove('dialog');
}

function showDialog(
    title,
    body,
    {
        submit,
        submitLabel = 'Сохранить',
        submitVariant = 'primary',
        footer = '',
        wide = false,
        side,
    } = {},
) {
    const revision = ++dialogRevision;
    dialog.classList.toggle('wide', wide);
    if (ui) {
        dialog.classList.add('dialog');
        for (const placement of ['left', 'right', 'center']) {
            dialog.classList.toggle('dialog--' + placement, (side || 'center') === placement);
        }
    }
    if (side) dialog.dataset.side = side;
    else delete dialog.dataset.side;
    dialog.innerHTML = `<form>
        <header class="dialog-heading dialog-head"><h2 class="dialog-title" id="dialog-title">${title}</h2><button type="button" class="icon-button" data-action="close-dialog" aria-label="Закрыть">${icon('close')}</button></header>
        <div class="dialog-body">${body}<p class="form-error" role="alert" hidden></p></div>
        <footer class="dialog-footer dialog-actions">${footer}<span class="spacer"></span>
        ${button('close-dialog', submit ? 'Отмена' : 'Закрыть', '', 'secondary')}
        ${submit ? `<button class="button ${submitVariant}" type="submit"><span class="control-label">${submitLabel}</span></button>` : ''}</footer>
    </form>`;
    const form = dialog.querySelector('form');
    enhanceControls(form);
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!submit) return;
        const confirm = form.querySelector('[type=submit]');
        if (confirm.disabled) return;
        const errorText = form.querySelector('.form-error');
        confirm.disabled = true;
        errorText.hidden = true;
        try {
            await submit(Object.fromEntries(new FormData(form)));
            if (revision === dialogRevision) closeDialog();
        } catch (error) {
            errorText.textContent = message(error);
            errorText.hidden = false;
        } finally {
            confirm.disabled = false;
        }
    });
    if (!dialog.open) dialog.showModal();
    (dialog.querySelector('input, textarea') || dialog.querySelector('button')).focus();
}

dialog.addEventListener('close', () => {
    if (!dialog.open) {
        ++dialogRevision;
        dialog.classList.remove('dialog');
    }
});

async function manageTags(
    target = null,
    selected = target?.tags?.map(({ id }) => id) || [],
    scope = 'idea',
) {
    const { data: catalog } = await client.tags();
    const tagRows = catalog
        .map(
            (tag) => `<div class="tag-row">
        ${
            target
                ? `<label class="tag-checkbox"><input type="checkbox" name="tag-${tag.id}" value="${tag.id}" ${selected.includes(tag.id) ? 'checked' : ''} />${tagChip(tag)}</label>`
                : tagChip(tag)
        }
        <button type="button" class="icon-button" data-edit-tag="${tag.id}" aria-label="Редактировать тег ${escape(tag.name)}">${icon('pen', 16)}</button>
    </div>`,
        )
        .join('');

    showDialog(
        target ? (scope === 'attachment' ? 'Теги материала' : 'Теги идеи') : 'Справочник тегов',
        catalog.length
            ? `<div class="tag-catalog">${tagRows}</div>`
            : '<p>Здесь будут теги, которые можно использовать повторно.</p>',
        {
            side: 'left',
            footer: '<button type="button" class="button secondary" data-new-tag>Создать тег</button>',
            submit: target
                ? async (values) => {
                      const tagIds = Object.values(values).map(Number);
                      if (scope === 'attachment')
                          await client.setAttachmentTags(target.ideaId, target.id, tagIds);
                      else {
                          const updated = await client.setIdeaTags(target.id, tagIds);
                          if (idea?.id === target.id) idea = updated;
                      }
                      render();
                      notify('Теги сохранены');
                  }
                : undefined,
        },
    );

    const edit = (tag) => {
        const form = dialog.querySelector('form');
        const checked = target ? [...new FormData(form).values()].map(Number) : [];
        tagForm(tag, (created) =>
            manageTags(target, target && created ? [...checked, created.id] : checked, scope),
        );
    };
    dialog.querySelector('[data-new-tag]').addEventListener('click', () => edit());
    dialog
        .querySelectorAll('[data-edit-tag]')
        .forEach((control) =>
            control.addEventListener('click', () =>
                edit(catalog.find(({ id }) => id === Number(control.dataset.editTag))),
            ),
        );
}

function tagForm(tag, back) {
    showDialog(
        tag ? 'Редактировать тег' : 'Новый тег',
        `
        <label class="field">Название<input name="name" required maxlength="40" value="${escape(tag?.name)}" placeholder="Например, фантастика" /></label>
        <fieldset class="tag-colors"><legend>Цвет</legend>
        ${Object.entries(tagColors)
            .map(
                ([color, label]) =>
                    `<label class="color-option" title="${label}"><input type="radio" name="color" value="${color}" aria-label="${label}" ${color === (tag?.color || 'violet') ? 'checked' : ''} />${tagChip({ color, name: '' })}</label>`,
            )
            .join('')}
        </fieldset>`,
        {
            side: 'left',
            submitLabel: tag ? 'Сохранить тег' : 'Создать тег',
            footer: `<button type="button" class="button secondary" data-back-tags>К тегам</button>
            ${tag ? '<button type="button" class="button danger-text" data-delete-tag>Удалить</button>' : ''}`,
            submit: async (data) => {
                const saved = tag
                    ? await client.updateTag(tag.id, data)
                    : await client.createTag(data);
                if (filters.tag?.id === saved.id) filters.tag = { ...filters.tag, ...saved };
                if (idea?.tags?.some(({ id }) => id === saved.id)) {
                    idea = {
                        ...idea,
                        tags: idea.tags.map((assigned) =>
                            assigned.id === saved.id ? saved : assigned,
                        ),
                    };
                }
                render();
                await back(tag ? undefined : saved);
            },
        },
    );
    dialog
        .querySelector('[data-back-tags]')
        .addEventListener('click', () => back().catch((error) => notify(message(error))));
    dialog.querySelector('[data-delete-tag]')?.addEventListener('click', () => {
        showDialog(
            'Удалить тег?',
            `<p>«${escape(tag.name)}» исчезнет из справочника и со всех идей и материалов.</p>`,
            {
                side: 'left',
                submitLabel: 'Удалить тег',
                submitVariant: 'danger',
                submit: async () => {
                    await client.deleteTag(tag.id);
                    if (filters.tag?.id === tag.id) {
                        filters.tag = null;
                        filters.page = 1;
                    }
                    if (idea?.tags)
                        idea = { ...idea, tags: idea.tags.filter(({ id }) => id !== tag.id) };
                    render();
                    await back();
                },
            },
        );
    });
}

async function filterTags() {
    const { data: catalog } = await client.tags();
    showDialog(
        'Фильтр по тегу',
        `${metadataScopePicker(filters.tag?.scope)}<div class="tag-catalog">
        <button type="button" class="tag-filter-choice" data-filter-tag=""><span>Все теги</span>${filters.tag ? '' : icon('check', 17)}</button>
        ${catalog.map((tag) => `<button type="button" class="tag-filter-choice" data-filter-tag="${tag.id}">${tagChip(tag)}${filters.tag?.id === tag.id ? icon('check', 17) : ''}</button>`).join('')}
        </div>${catalog.length ? '' : '<p>Создай первый тег и назначь его идее.</p>'}`,
    );
    dialog.querySelectorAll('[data-filter-tag]').forEach((control) => {
        control.addEventListener('click', () => {
            const tag = catalog.find(({ id }) => id === Number(control.dataset.filterTag));
            const scope = dialog.querySelector('[name=metadataScope]:checked').value;
            filters.tag = tag ? { ...tag, scope } : null;
            filters.page = 1;
            closeDialog();
            render();
            document.querySelector('[data-action=filter-tags]').focus();
        });
    });
}

function ideaForm(item) {
    const status = item?.status ?? 'inbox';
    showDialog(
        item ? 'Редактировать идею' : 'Новая идея',
        `
        <label class="field">Рабочее название<input name="workingTitle" required maxlength="200" value="${escape(item?.workingTitle)}" placeholder="Что, если…?" /></label>
        <label class="field">Задумка<textarea name="premise" rows="3" maxlength="2000" placeholder="О чём этот мультфильм?">${escape(item?.premise)}</textarea></label>
        <div class="field stage-picker">
        <span id="stage-label" class="field-label">Этап</span>
        <input type="hidden" name="status" value="${status}" />
        <button type="button" class="stage-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="stage-options" aria-labelledby="stage-label stage-value">
            <span class="picker-dot stage-${status}"></span><span id="stage-value">${stages[status]}</span>${icon('chevron', 17)}
        </button>
        <div id="stage-options" class="stage-options" role="listbox" aria-labelledby="stage-label" hidden>
        ${Object.entries(stages)
            .map(
                ([key, value]) =>
                    `<button type="button" class="stage-option" role="option" tabindex="-1" data-stage="${key}" aria-selected="${key === status}">
                        <span class="picker-dot stage-${key}"></span><span>${value}</span>${icon('check', 17)}
                    </button>`,
            )
            .join('')}
        </div></div>
        ${
            item
                ? `<label class="field">Заметки<textarea name="notes" rows="3" maxlength="5000" placeholder="Детали для себя">${escape(item.notes)}</textarea></label>
        <div class="idea-edit-metadata" role="group" aria-label="Теги и поля идеи">
            ${button('assign-tags', 'Теги', 'tag', 'secondary')}
            ${button('idea-fields', 'Поля', 'layers', 'secondary')}
        </div>`
                : ''
        }`,
        {
            submitLabel: item ? 'Сохранить' : 'Создать идею',
            footer: item ? button('delete-idea', 'Удалить', 'trash', 'danger-text') : '',
            submit: async (data) => {
                if (item) {
                    idea = await client.updateIdea(item.id, data);
                    render();
                    notify('Идея обновлена');
                } else {
                    const created = await client.createIdea(data);
                    await openIdea(created.id);
                    notify('Идея создана');
                }
            },
        },
    );
    const picker = dialog.querySelector('.stage-picker');
    bindPicker(picker, { options: stages, value: status, label: 'Этап' }, (status) => {
        picker.querySelector('input[name=status]').value = status;
        const stageLabel = picker.querySelector('#stage-value');
        if (stageLabel) {
            stageLabel.textContent = stages[status];
            picker.querySelector('.picker-dot').className = `picker-dot stage-${status}`;
        }
    });
}

async function editIdeaMetadata(openPanel) {
    const id = idea.id;
    const draft = Object.fromEntries(new FormData(dialog.querySelector('form')));
    await openPanel();
    dialog.addEventListener(
        'close',
        () => {
            if (idea?.id === id && !dialog.open) ideaForm({ ...idea, ...draft });
        },
        { once: true },
    );
}

function bindPicker(picker, config, onChange) {
    const trigger = picker.querySelector('[aria-haspopup=listbox]');
    const menu = picker.querySelector('[role=listbox]');
    if (useSharedPicker(trigger, menu, { ...config, onChange })) return;
    const options = [...menu.querySelectorAll('[role=option]')];
    const selected = () => menu.querySelector('[aria-selected=true]');
    function close(refocus = false) {
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        if (refocus) trigger.focus();
    }
    function open() {
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        selected().focus();
    }
    trigger.addEventListener('click', () => (menu.hidden ? open() : close(true)));
    menu.addEventListener('click', (event) => {
        const option = event.target.closest('[role=option]');
        if (!option) return;
        selected().setAttribute('aria-selected', 'false');
        option.setAttribute('aria-selected', 'true');
        onChange(option.dataset.stage ?? option.dataset.sort);
        close(true);
    });
    picker.addEventListener('focusout', (event) => {
        if (!picker.contains(event.relatedTarget)) close();
    });
    picker.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !menu.hidden) {
            event.preventDefault();
            close(true);
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        if (menu.hidden) return open();
        const current = options.indexOf(document.activeElement);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const index =
            event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? options.length - 1
                  : (current + delta + options.length) % options.length;
        options[index].focus();
    });
}

function confirmDelete() {
    const target = idea;
    showDialog(
        'Удалить идею?',
        `<p>«${escape(target.workingTitle)}» будет удалена вместе со сценариями и их версиями.</p>`,
        {
            submitLabel: 'Удалить идею',
            submitVariant: 'danger',
            submit: async () => {
                if (!(await readyToLeave()))
                    throw new Error('Сначала разберись с изменениями в черновике.');
                await client.deleteIdea(target.id);
                await viewLibrary();
                notify('Идея удалена');
            },
        },
    );
}

async function newScript() {
    if (!(await readyToLeave())) return;
    const base = editor;
    showDialog(
        'Новый вариант',
        `
        <label class="field">Название варианта<input name="label" required maxlength="120" placeholder="Например, другой финал" value="${variants.length ? '' : 'Основной сценарий'}" /></label>
        ${base ? '<label class="checkbox"><input type="checkbox" name="copy" /> Скопировать текст текущего варианта</label>' : ''}`,
        {
            submitLabel: 'Создать вариант',
            submit: async ({ label, copy }) => {
                const created = await client.createScript(idea.id, {
                    label,
                    ...(copy && { draftText: base.draft }),
                });
                variants.push(created);
                await selectScript(created.id);
                notify('Вариант создан');
            },
        },
    );
}

async function refreshHistory() {
    history = (await client.versions(idea.id, editor.id)).data;
}

async function toggleHistory() {
    historyOpen = !historyOpen;
    if (historyOpen) {
        try {
            await refreshHistory();
        } catch (error) {
            historyOpen = false;
            throw error;
        }
    }
    saveIdeaLocation();
    render();
}

async function snapshot() {
    const target = editor;
    if (!(await save(target))) return notify('Сначала сохрани текущий черновик.');
    showDialog(
        'Сохранить версию',
        '<label class="field">Название редакции<input name="label" required maxlength="120" placeholder="Например, после правок финала" /></label>',
        {
            submitLabel: 'Сохранить версию',
            submit: async ({ label }) => {
                await client.snapshot(target.ideaId, target.id, {
                    label,
                    revision: target.revision,
                });
                await refreshHistory();
                historyOpen = true;
                saveIdeaLocation();
                render();
                notify('Версия сохранена');
            },
        },
    );
}

async function viewVersion(id) {
    const target = editor;
    const revision = await client.version(target.ideaId, target.id, id);
    showDialog(
        'Сохранённая редакция',
        `
        <div class="version-caption"><strong>${escape(revision.label === 'Before restore' ? 'Перед восстановлением' : revision.label)}</strong><span>${formatDate(revision.createdAt)}</span></div>
        <pre class="version-text">${escape(revision.body || 'Пустой сценарий')}</pre>
        <p class="field-note">Текущий текст сохраняется в истории перед восстановлением.</p>`,
        {
            wide: true,
            submitLabel: 'Восстановить',
            submit: async () => {
                if (!(await save(target))) throw new Error('Сначала сохрани текущий черновик.');
                let updated;
                try {
                    updated = await client.restore(target.ideaId, target.id, id, {
                        revision: target.revision,
                    });
                } catch (error) {
                    if (error.status === 409) {
                        target.conflict = error;
                        renderSaveStatus();
                    }
                    throw error;
                }
                editor = newEditor(updated);
                render();
                await refreshHistory();
                render();
                notify('Редакция восстановлена');
            },
        },
    );
}

async function compareDraft() {
    const target = editor;
    const remote = await client.script(target.ideaId, target.id);
    showDialog(
        'Сравнить черновики',
        `
        <div class="comparison"><div><h3>Мой текст</h3><pre class="version-text">${escape(target.draft)}</pre></div>
        <div><h3>На сервере</h3><pre class="version-text">${escape(remote.draftText)}</pre></div></div>
        <p class="field-note">Закрой окно, чтобы скопировать или объединить текст вручную.</p>`,
        {
            wide: true,
            footer: button('use-remote', 'Загрузить с сервера', '', 'secondary'),
            submitLabel: 'Сохранить мой текст',
            submit: async () => {
                target.revision = remote.revision;
                target.saved = remote.draftText;
                target.conflict = null;
                if (!(await save(target))) throw target.conflict || target.error;
                notify('Черновик сохранён');
            },
        },
    );
    dialog.querySelector('[data-action=use-remote]').addEventListener('click', () => {
        if (!window.confirm('Заменить текст в редакторе версией с сервера?')) return;
        editor = newEditor(remote);
        closeDialog();
        render();
    });
}

function authForm(register = false) {
    showDialog(
        register ? 'Создать аккаунт' : 'Войти в студию',
        `
        <p>${register ? 'Идеи и сценарии будут храниться в личной библиотеке.' : 'Открой свою библиотеку идей.'}</p>
        ${register ? '<label class="field">Имя<input name="name" required minlength="2" maxlength="100" autocomplete="name" /></label>' : ''}
        <label class="field">Почта<input name="email" type="email" required autocomplete="username" /></label>
        <label class="field">Пароль<input name="password" type="password" required ${register ? 'minlength="8"' : ''} autocomplete="${register ? 'new-password' : 'current-password'}" /></label>`,
        {
            submitLabel: register ? 'Создать аккаунт' : 'Войти',
            footer: button(
                register ? 'login' : 'register',
                register ? 'Уже есть аккаунт' : 'Создать аккаунт',
                '',
                'auth-switch',
            ),
            submit: async (body) => {
                const { token } = await request(`/auth/${register ? 'register' : 'login'}`, {
                    method: 'POST',
                    body,
                });
                const profile = await request('/users/me', { token });
                const continuation = user?.id === profile.id;
                if (user && !continuation && editor && editor.draft !== editor.saved) {
                    throw new Error('Войди в тот же аккаунт, чтобы сохранить открытый черновик.');
                }
                if (!continuation && !(await readyToLeave()))
                    throw new Error('Сначала сохрани открытый черновик.');
                sessionStorage.setItem(tokenKey, token);
                client = liveClient(token);
                user = profile;
                if (continuation && idea) {
                    if (editor) await save(editor);
                    render();
                } else if (readIdeaLocation().ideaId && !readIdeaLocation().guest) {
                    await restoreIdeaLocation();
                } else await viewLibrary('', true, 'replaceState');
            },
        },
    );
}

async function logout() {
    if (!(await readyToLeave())) return;
    sessionStorage.removeItem(tokenKey);
    user = null;
    client = demo;
    await viewLibrary('', true, 'replaceState');
}

const fieldUI = createFieldUI({
    dialog,
    showDialog,
    enhanceControls,
    useSharedPicker,
    closeDialog,
    escape,
    getClient: () => client,
    notify,
    updateCatalog(definitions) {
        if (!filters.field) return;
        const field = definitions.find(({ id }) => id === filters.field.id);
        if (field?.name === filters.field.name) return;
        if (field) filters.field.name = field.name;
        else {
            filters.field = null;
            filters.page = 1;
        }
        render();
    },
    applyFilter(filter) {
        filters.field = filter;
        filters.page = 1;
        render();
        document.querySelector('[data-action=filter-fields]').focus();
    },
});

const actions = {
    'retry-idea-location': restoreIdeaLocation,
    'idea-scripts': () => {
        if (!materialsOpen) return;
        materialsOpen = false;
        saveIdeaLocation('pushState');
        render();
        document.querySelector('[data-action=idea-scripts]').focus();
    },
    'idea-materials': () => {
        if (materialsOpen) return;
        materialsOpen = true;
        saveIdeaLocation('pushState');
        render();
        document.querySelector('[data-action=idea-materials]').focus();
    },
    'manage-fields': () => fieldUI.catalog(),
    'idea-fields': () =>
        editIdeaMetadata(() =>
            fieldUI.values(idea, (updated) => {
                idea = updated;
                render();
                notify('Поля сохранены');
            }),
        ),
    'filter-fields': () => fieldUI.filter(filters.field),
    'manage-tags': () => manageTags(),
    'assign-tags': () => editIdeaMetadata(() => manageTags(idea)),
    'filter-tags': filterTags,
    library: backToLibrary,
    filter: (control) => viewLibrary(control.dataset.status),
    clear: () => viewLibrary('', true),
    view: (control) => {
        filters.view = control.dataset.view;
        app.querySelectorAll('[data-action=view]').forEach((item) =>
            item.setAttribute('aria-pressed', String(item === control)),
        );
        app.querySelector('.cards')?.classList.toggle('as-list', filters.view === 'list');
    },
    page: async (control) => {
        const page = Number(control.dataset.page);
        if (page === filters.page) return;
        filters.page = page;
        await refreshLibrary();
        const title = document.querySelector('#library-title');
        if (!title) return;
        title.setAttribute('tabindex', '-1');
        title.focus({ preventScroll: true });
        if (title.getBoundingClientRect().top < 0) title.scrollIntoView({ block: 'start' });
    },
    'page-size': async (control) => {
        const size = Number(control.dataset.size);
        if (size === filters.perPage) return;
        filters.perPage = size;
        filters.page = 1;
        await refreshLibrary();
        document
            .querySelector(`[data-action="page-size"][data-size="${size}"]`)
            ?.focus({ preventScroll: true });
    },
    'retry-library': refreshLibrary,
    'new-idea': async () => {
        if (await readyToLeave()) ideaForm();
    },
    'edit-idea': () => ideaForm(idea),
    'delete-idea': confirmDelete,
    'open-idea': (control) => openIdea(Number(control.dataset.id)),
    'new-script': newScript,
    'select-script': (control) => selectScript(Number(control.dataset.id)),
    'retry-save': () => save(),
    snapshot,
    history: toggleHistory,
    'view-version': (control) => viewVersion(Number(control.dataset.id)),
    compare: compareDraft,
    login: () => authForm(),
    register: () => authForm(true),
    logout,
    'close-dialog': closeDialog,
    menu: (control) => {
        const opened = document.querySelector('.frame').classList.toggle('menu-open');
        control.setAttribute('aria-expanded', String(opened));
    },
};

function handleAction(event) {
    const control = event.target.closest('button[data-action]');
    const action = control && actions[control.dataset.action];
    if (action)
        Promise.resolve()
            .then(() => action(control))
            .catch((error) => notify(message(error)));
}

app.addEventListener('click', handleAction);
dialog.addEventListener('click', handleAction);
dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog();
});

app.addEventListener('input', (event) => {
    const { id, value } = event.target;
    if (id === 'search') {
        filters.search = value;
        filters.page = 1;
        ++loadId;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(async () => {
            if (idea) {
                if (await readyToLeave()) {
                    await viewLibrary('');
                    document.querySelector('#search').focus();
                }
            } else void refreshLibrary();
        }, 200);
    }
    if (id === 'draft' && editor) {
        editor.draft = value;
        const entry = editor;
        document.querySelector('#draft-size').textContent = wordCount(value);
        clearTimeout(entry.timer);
        if (!entry.conflict) entry.timer = setTimeout(() => void save(entry), 650);
        renderSaveStatus();
    }
});

document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !dialog.open) {
        event.preventDefault();
        document.querySelector('#search').focus();
    }
    if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's' &&
        editor &&
        !dialog.open
    ) {
        event.preventDefault();
        void save();
    }
});

const initialToken = sessionStorage.getItem(tokenKey);
if (initialToken) {
    try {
        user = await request('/users/me', { token: initialToken });
        client = liveClient(initialToken);
    } catch (error) {
        if (error.status === 401) sessionStorage.removeItem(tokenKey);
        notify(message(error));
    }
}
if (readIdeaLocation().ideaId) await restoreIdeaLocation();
else render();
