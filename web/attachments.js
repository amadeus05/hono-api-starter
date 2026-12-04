import { icon } from './icons.js';

const extensions = '.png,.jpg,.jpeg,.gif,.webp,.svg,.mp3,.mp4,.webm';
const sizeFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const MiB = 1024 * 1024;

function sizeLabel(size) {
    return size >= MiB
        ? `${sizeFormat.format(size / MiB)} МБ`
        : `${sizeFormat.format(size / 1024)} КБ`;
}

export function mountAttachments(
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
        tagChip,
        editTags,
        editFields,
    },
) {
    const iconButton = (glyph, label, action) =>
        `<button type="button" class="icon-button" aria-label="${label}" title="${label}" data-action="${action}">${icon(glyph, 17)}</button>`;
    const translate = (error) => {
        if (error?.data?.code === 'ATTACHMENT_FORMAT')
            return 'Файл не соответствует поддерживаемому формату.';
        if (error?.data?.code === 'ATTACHMENT_TOO_LARGE')
            return `Файл превышает лимит ${error.data.params.maxMiB} МБ.`;
        return message(error);
    };
    const dialog = document.querySelector('#dialog');
    let items = [];
    let refreshId = 0;
    root.innerHTML = `<section class="materials-panel" aria-labelledby="materials-title">
        <div class="materials-heading">
            <div><h2 id="materials-title">Материалы</h2><span id="materials-count" class="count" hidden></span></div>
            <button class="button primary" type="button" data-action="pick-files">${icon('plus', 18)}<span class="control-label">Добавить файлы</span></button>
        </div>
        <input class="visually-hidden" type="file" accept="${extensions}" multiple tabindex="-1" aria-label="Выбрать файлы" />
        <button class="materials-drop" type="button" data-action="pick-files">
            <span class="idea-symbol motif-0">${icon('upload', 22)}</span>
            <span><strong>Перетащи файлы сюда</strong><small>Картинки, SVG, MP3 и видео MP4 или WebM</small></span>
        </button>
        <div class="materials-list" aria-live="polite"><div class="loading">Загружаем материалы…</div></div>
    </section>`;
    enhanceControls(root);
    const input = root.querySelector('input[type=file]');
    const list = root.querySelector('.materials-list');
    const count = root.querySelector('#materials-count');
    const drop = root.querySelector('.materials-drop');

    function paint() {
        count.textContent = items.length;
        count.hidden = items.length === 0;
        list.innerHTML = items
            .map((item) => {
                const kind = item.mimeType.split('/')[0];
                const name = escape(item.name);
                const url = escape(item.url);
                const scope = variants.find(({ id }) => id === item.variantId)?.label || 'Вся идея';
                const visual =
                    kind === 'image'
                        ? `<button type="button" class="material-preview" data-action="preview" aria-label="Открыть изображение ${name}"><img src="${url}" alt="" loading="lazy" /></button>`
                        : `<span class="idea-symbol ${kind === 'audio' ? 'motif-0' : 'motif-1'}">${icon(kind === 'audio' ? 'audio' : 'film', 21)}</span>`;
                return `<article class="material-card" data-material-id="${item.id}">
                <div class="material-info">
                    ${visual}
                    <div class="material-copy">
                        <h3 title="${name}">${name}</h3>
                        <div class="material-meta"><span>${escape(item.mimeType === 'image/svg+xml' ? 'SVG' : item.mimeType === 'audio/mpeg' ? 'MP3' : item.mimeType.split('/')[1].toUpperCase())}</span>
                            <span>${sizeLabel(item.size)}</span><span>${escape(scope)}</span></div>
                    </div>
                    <div class="material-actions">
                        <a class="icon-button" href="${escape(item.downloadUrl)}" download="${name}" rel="noreferrer" title="Скачать" aria-label="Скачать">${icon('download', 17)}</a>
                        ${iconButton('pen', 'Изменить', 'edit')}
                        ${iconButton('trash', 'Удалить', 'delete')}
                    </div>
                </div>
                ${item.note ? `<p class="material-note">${escape(item.note)}</p>` : ''}
                ${kind === 'audio' ? `<audio controls preload="none" src="${url}" aria-label="Озвучка ${name}"></audio>` : ''}
                ${kind === 'video' ? '<button type="button" class="button secondary material-video" data-action="preview">Смотреть видео</button>' : ''}
                <div class="material-metadata">
                    ${item.tags?.length ? `<div class="tag-chips">${item.tags.map(tagChip).join('')}</div>` : ''}
                    <div class="material-metadata-actions">
                        <button type="button" class="button secondary" data-action="attachment-tags">${icon('tag', 15)}<span class="control-label">Теги</span></button>
                        <button type="button" class="button secondary" data-action="attachment-fields">${icon('layers', 15)}<span class="control-label">Поля</span>${Object.keys(item.fields || {}).length ? ` <span class="count">${Object.keys(item.fields).length}</span>` : ''}</button>
                    </div>
                </div>
            </article>`;
            })
            .join('');
        enhanceControls(list);
    }

    async function refresh() {
        const stamp = ++refreshId;
        try {
            const data = await client.attachments(ideaId);
            if (!root.isConnected || stamp !== refreshId) return;
            items = data.data;
            paint();
        } catch (error) {
            if (!root.isConnected || stamp !== refreshId) return;
            list.innerHTML = `<div class="materials-error"><span>${escape(translate(error))}</span><button class="button secondary" data-action="retry" type="button">Повторить</button></div>`;
            enhanceControls(list);
        }
    }

    function assignment(variantId) {
        if (!variants.length) return '';
        return `<fieldset class="field field-choice-group"><legend>К чему прикрепить</legend>
            <div class="field-choices">${[
                [null, 'К идее'],
                ...variants.map(({ id, label }) => [id, label]),
            ]
                .map(
                    ([id, label]) =>
                        `<label><input type="radio" name="variantId" value="${id ?? ''}" ${(variantId ?? null) === id ? 'checked' : ''} /><span>${escape(label)}</span></label>`,
                )
                .join('')}
            </div></fieldset>`;
    }

    function upload(selected) {
        if (!selected.length) return;
        let queue = [...selected];
        let queueElement;
        const renderQueue = () => {
            queueElement.innerHTML = queue
                .map(
                    (file) =>
                        `<li><span>${escape(file.name)}</span><small>${sizeLabel(file.size)}</small></li>`,
                )
                .join('');
        };
        showDialog(
            'Добавить материалы',
            `<ul class="upload-queue"></ul>${assignment(currentVariantId)}
            <div class="upload-progress" data-upload-progress hidden>
                <div class="upload-progress-header">
                    <span id="upload-progress-label" role="status"></span><span data-upload-percent aria-hidden="true"></span>
                </div>
                <progress aria-labelledby="upload-progress-label" max="100" value="0"></progress>
                <small data-upload-bytes></small>
            </div>`,
            {
                submitLabel: 'Загрузить',
                submit: async ({ variantId }) => {
                    const progress = dialog.querySelector('[data-upload-progress]');
                    const label = progress.querySelector('#upload-progress-label');
                    const meter = progress.querySelector('progress');
                    const percent = progress.querySelector('[data-upload-percent]');
                    const bytes = progress.querySelector('[data-upload-bytes]');
                    progress.hidden = false;
                    const pending = [...queue];
                    const failures = [];
                    for (const [index, file] of pending.entries()) {
                        const position = `${index + 1} из ${pending.length}`;
                        function updateProgress(uploaded, sent) {
                            const loaded = Math.min(uploaded, file.size);
                            const value = sent
                                ? 100
                                : Math.min(
                                      99,
                                      file.size ? Math.floor((loaded / file.size) * 100) : 0,
                                  );
                            const status = sent
                                ? `Сохраняем файл ${position}…`
                                : `Загрузка файла ${position}`;
                            if (label.textContent !== status) label.textContent = status;
                            meter.value = value;
                            percent.textContent = `${value}%`;
                            bytes.textContent = `${sizeLabel(loaded)} из ${sizeLabel(file.size)}`;
                        }
                        updateProgress(0, false);
                        try {
                            await client.uploadAttachment(
                                ideaId,
                                file,
                                variantId ? Number(variantId) : null,
                                updateProgress,
                            );
                            queue = queue.filter((entry) => entry !== file);
                        } catch (error) {
                            failures.push(`${file.name}: ${translate(error)}`);
                        }
                    }
                    await refresh();
                    if (failures.length) {
                        progress.hidden = true;
                        if (queueElement.isConnected) renderQueue();
                        throw new Error(failures.join('\n'));
                    }
                    notify('Материалы добавлены');
                },
            },
        );
        queueElement = dialog.querySelector('.upload-queue');
        renderQueue();
    }

    function edit(item) {
        showDialog(
            'Изменить материал',
            `
            <label class="field">Название<input name="name" value="${escape(item.name)}" maxlength="180" required /></label>
            <label class="field">Заметка<textarea name="note" maxlength="1000" rows="3">${escape(item.note)}</textarea></label>
            ${assignment(item.variantId)}`,
            {
                submit: async ({ name, note, variantId }) => {
                    await client.updateAttachment(ideaId, item.id, {
                        name,
                        note,
                        variantId: variantId ? Number(variantId) : null,
                    });
                    await refresh();
                    notify('Материал обновлён');
                },
            },
        );
    }

    function remove(item) {
        showDialog(
            'Удалить файл?',
            `<p>«${escape(item.name)}» будет удалён из материалов идеи.</p>`,
            {
                submitLabel: 'Удалить',
                submitVariant: 'danger',
                submit: async () => {
                    await client.deleteAttachment(ideaId, item.id);
                    await refresh();
                    notify('Файл удалён');
                },
            },
        );
    }

    function preview(item) {
        const url = escape(item.url);
        const name = escape(item.name);
        const player = item.mimeType.startsWith('video/')
            ? `<video src="${url}" controls playsinline preload="metadata" aria-label="${name}"></video>`
            : `<img src="${url}" alt="${name}" />`;
        showDialog(name, `<div class="material-large-preview">${player}</div>`, { wide: true });
    }

    root.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const action = button.dataset.action;
        if (action === 'pick-files') return input.click();
        if (action === 'retry') return void refresh();
        const id = Number(button.closest('[data-material-id]')?.dataset.materialId);
        const item = items.find((entry) => entry.id === id);
        if (!item) return;
        if (action === 'edit') edit(item);
        if (action === 'delete') remove(item);
        if (action === 'preview') preview(item);
        if (action === 'attachment-tags')
            void editTags(item).catch((error) => notify(translate(error)));
        if (action === 'attachment-fields')
            void editFields(item).catch((error) => notify(translate(error)));
    });
    input.addEventListener('change', () => {
        upload([...input.files]);
        input.value = '';
    });
    drop.addEventListener('dragover', (event) => {
        event.preventDefault();
        drop.classList.add('dragging');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', (event) => {
        event.preventDefault();
        drop.classList.remove('dragging');
        upload([...(event.dataTransfer?.files ?? [])]);
    });
    void refresh();
}
