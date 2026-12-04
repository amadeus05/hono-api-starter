import { icon } from './icons.js';

const date = new Intl.DateTimeFormat('ru', { dateStyle: 'medium', timeStyle: 'short' });

export function mountAnimations(
    root,
    {
        client,
        ideaId,
        variants,
        currentVariantId,
        escape,
        showDialog,
        enhanceControls,
        notify,
        message,
    },
) {
    root.innerHTML = `<section class="materials-panel animations-panel" aria-labelledby="animations-title">
        <div class="materials-heading">
            <h2 id="animations-title">Готовая анимация</h2>
            ${client.animations ? action('create', 'Добавить анимацию', 'plus') : ''}
        </div>
        <div class="animation-list"></div>
    </section>`;
    enhanceControls(root);
    const list = root.querySelector('.animation-list');
    if (!client.animations) {
        list.innerHTML =
            '<p class="animation-empty">Войди в аккаунт, чтобы сохранять файлы и их версии.</p><button type="button" class="button secondary" data-action="login">Войти</button>';
        enhanceControls(list);
        return;
    }

    let items = [];
    function action(code, text, glyph = '') {
        return `<button type="button" class="button secondary" data-animation-action="${code}">${glyph ? icon(glyph, 17) : ''}<span class="control-label">${text}</span></button>`;
    }
    async function refresh() {
        try {
            items = (await client.animations(ideaId)).data;
            if (root.isConnected) paint();
        } catch (error) {
            if (root.isConnected) {
                list.innerHTML = `<div class="materials-error"><span>${escape(message(error))}</span>${action('retry', 'Повторить')}</div>`;
                enhanceControls(list);
            }
        }
    }
    function paint() {
        list.innerHTML =
            items
                .map((item) => {
                    const variant =
                        variants.find(({ id }) => id === item.variantId)?.label || 'Вся идея';
                    return `<article class="animation-card" data-animation-id="${item.id}">
                <div class="animation-card-heading">
                    <span class="idea-symbol motif-0">${icon('film', 21)}</span>
                    <div><h3>${escape(item.label)}</h3><small>${escape(variant)}</small></div>
                    ${action('upload', 'Загрузить версию', 'upload')}
                </div>
                ${item.versions.length ? `<div class="animation-versions">${item.versions.map(versionRow).join('')}</div>` : '<p class="animation-empty">Загрузи HTML-файл, чтобы создать первую версию.</p>'}
            </article>`;
                })
                .join('') ||
            '<p class="animation-empty">Добавь анимацию, чтобы хранить её версии в одном месте.</p>';
        enhanceControls(list);
    }
    function versionRow(version) {
        const name = escape(version.name);
        return `<div class="animation-version" data-version-id="${version.id}">
            <div class="animation-version-copy">
                <div class="animation-version-title"><strong>v${version.number}</strong>${version.current ? '<span class="animation-current">Текущая</span>' : ''}</div>
                <small title="${name}">${name} · ${date.format(new Date(version.createdAt))}</small>
                ${version.note ? `<p>${escape(version.note)}</p>` : ''}
            </div>
            <div class="animation-version-actions">
                ${action('preview', 'Запустить')}
                <a class="icon-button" href="${escape(version.downloadUrl)}" download="${name}" aria-label="Скачать v${version.number}" title="Скачать">${icon('download', 17)}</a>
                ${version.current ? '' : `<button type="button" class="icon-button" data-animation-action="current" aria-label="Сделать v${version.number} текущей" title="Сделать текущей">${icon('check', 18)}</button>`}
            </div>
        </div>`;
    }
    function create() {
        const choices = [[null, 'К идее'], ...variants.map(({ id, label }) => [id, label])];
        showDialog(
            'Новая анимация',
            `
            <label class="field">Название<input name="label" required maxlength="120" value="${items.length ? '' : 'Основная анимация'}" /></label>
            ${variants.length ? `<fieldset class="field field-choice-group"><legend>К чему прикрепить</legend><div class="field-choices">${choices.map(([id, name]) => `<label><input type="radio" name="variantId" value="${id ?? ''}" ${(currentVariantId ?? null) === id ? 'checked' : ''} /><span>${escape(name)}</span></label>`).join('')}</div></fieldset>` : ''}`,
            {
                submitLabel: 'Создать',
                submit: async ({ label, variantId }) => {
                    await client.createAnimation(ideaId, {
                        label,
                        variantId: variantId ? Number(variantId) : null,
                    });
                    await refresh();
                },
            },
        );
    }
    function upload(item) {
        showDialog(
            'Загрузить версию',
            `
            <div class="field">
                <span id="animation-file-label">HTML-файл</span>
                <input type="file" name="file" accept=".html,.htm,text/html" hidden />
                <div class="animation-file-picker" role="group" aria-labelledby="animation-file-label">
                    <button type="button" class="button secondary" data-choose-animation-file>
                        ${icon('upload', 17)}<span class="control-label">Выбрать HTML</span>
                    </button>
                    <span class="animation-file-name" data-animation-file-name role="status">Файл не выбран</span>
                </div>
            </div>
            <label class="field">Что изменилось<textarea name="note" rows="3" maxlength="1000"></textarea></label>
            <div class="upload-progress" data-animation-progress hidden>
                <span id="animation-progress-label" role="status">Загрузка файла</span>
                <progress aria-labelledby="animation-progress-label" max="100" value="0"></progress>
            </div>`,
            {
                submitLabel: 'Загрузить',
                submit: async ({ file, note }) => {
                    if (!file?.size) throw new Error('Выбери HTML-файл.');
                    const transfer = document.querySelector('[data-animation-progress]');
                    const label = transfer.querySelector('span');
                    const progress = transfer.querySelector('progress');
                    transfer.hidden = false;
                    await client.uploadAnimation(ideaId, item.id, file, note, (loaded, sent) => {
                        const percent = sent
                            ? 100
                            : Math.min(99, Math.floor((100 * loaded) / file.size));
                        progress.value = percent;
                        label.textContent = sent
                            ? 'Сохраняем версию…'
                            : `Загрузка файла · ${percent}%`;
                    });
                    await refresh();
                    notify('Версия добавлена');
                },
            },
        );
        const dialog = document.querySelector('#dialog');
        const input = dialog.querySelector('input[name="file"]');
        const choose = dialog.querySelector('[data-choose-animation-file]');
        const name = dialog.querySelector('[data-animation-file-name]');
        choose.addEventListener('click', () => input.click());
        input.addEventListener('change', () => {
            const file = input.files[0];
            name.textContent = file?.name || 'Файл не выбран';
            name.title = file?.name || '';
            name.classList.toggle('has-file', Boolean(file));
        });
        choose.focus();
    }
    root.addEventListener('click', (event) => {
        const control = event.target.closest('[data-animation-action]');
        if (!control) return;
        const { animationAction } = control.dataset;
        if (animationAction === 'retry') return void refresh();
        if (animationAction === 'create') return create();
        const id = Number(control.closest('[data-animation-id]')?.dataset.animationId);
        const item = items.find((record) => record.id === id);
        if (!item) return;
        if (animationAction === 'upload') return upload(item);
        const versionId = Number(control.closest('[data-version-id]')?.dataset.versionId);
        const version = item.versions.find((record) => record.id === versionId);
        if (!version) return;
        if (animationAction === 'preview') {
            showDialog(
                `${escape(item.label)} · v${version.number}`,
                `<iframe class="animation-preview" title="Предпросмотр анимации" sandbox="allow-scripts" referrerpolicy="no-referrer" src="${escape(version.url)}"></iframe>`,
                { wide: true },
            );
        } else if (animationAction === 'current' && !control.disabled) {
            control.disabled = true;
            void client
                .setCurrentAnimation(ideaId, id, versionId)
                .then(() => refresh())
                .catch((error) => notify(message(error)))
                .finally(() => {
                    control.disabled = false;
                });
        }
    });
    list.innerHTML = '<div class="loading">Загружаем версии…</div>';
    void refresh();
}
