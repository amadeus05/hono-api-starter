import { icon } from './icons.js';

const kinds = {
    text: 'Текст',
    number: 'Число',
    date: 'Дата',
    boolean: 'Да / нет',
    select: 'Список',
    link: 'Ссылка',
};
const propertyIcons = {
    text: 'pen',
    number: 'hash',
    date: 'calendar',
    boolean: 'check',
    select: 'list',
    link: 'link',
};

const booleanOptions = [
    ['true', 'Да'],
    ['false', 'Нет'],
];
const maxNewFields = 12;
const readOptions = (text = '') =>
    text
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean);

export function metadataScopePicker(scope = 'idea') {
    return `<fieldset class="field field-choice-group"><legend>Где искать</legend><div class="field-choices">
        <label><input type="radio" name="metadataScope" value="idea" ${scope !== 'attachment' ? 'checked' : ''}/><span>На идеях</span></label>
        <label><input type="radio" name="metadataScope" value="attachment" ${scope === 'attachment' ? 'checked' : ''}/><span>На материалах</span></label>
    </div></fieldset>`;
}

export function createFieldUI({
    dialog,
    showDialog,
    enhanceControls,
    useSharedPicker,
    closeDialog,
    escape,
    getClient,
    updateCatalog,
    applyFilter,
    notify,
}) {
    const showPanel = (title, body, options) =>
        showDialog(title, body, { ...options, side: 'right' });
    function onClick(selector, callback) {
        dialog.querySelectorAll(selector).forEach((control) =>
            control.addEventListener('click', () => {
                Promise.resolve()
                    .then(() => callback(control))
                    .catch((error) => notify(error.message));
            }),
        );
    }

    function choices(name, options, selected) {
        return `<div class="field-choices">${options
            .map(
                ([value, label]) =>
                    `<label><input type="radio" name="${name}" value="${escape(value)}" ${String(selected ?? '') === value ? 'checked' : ''}/><span>${escape(label)}</span></label>`,
            )
            .join('')}</div>`;
    }

    function valueInput(field, name, value, emptyLabel = 'Без значения') {
        if (field.kind === 'boolean' || field.kind === 'select') {
            const options =
                field.kind === 'boolean'
                    ? booleanOptions
                    : field.options.map((option) =>
                          typeof option === 'string' ? [option, option] : [option.id, option.label],
                      );
            const selected =
                options.find(([id]) => id === value) ??
                options.find(([, label]) => label === value);
            return choices(name, [['', emptyLabel], ...options], selected?.[0] ?? value);
        }
        const label =
            name === 'fieldMin' || name === 'fieldMax' ? '' : `aria-label="${escape(field.name)}"`;
        const type = field.kind === 'link' ? (name === 'fieldValue' ? 'text' : 'url') : field.kind;
        const placeholder =
            type === 'url'
                ? 'https://…'
                : name.startsWith('field-') && type !== 'date'
                  ? 'Не заполнено'
                  : '';
        return `<input name="${name}" type="${type}" ${label} ${field.kind === 'number' ? 'step="any"' : ''} ${placeholder ? `placeholder="${placeholder}"` : ''} maxlength="1000" value="${escape(value ?? '')}" />`;
    }

    function decode(field, input) {
        const value = input?.trim();
        if (!value) return null;
        if (field.kind === 'number') return Number(value);
        if (field.kind === 'boolean') return value === 'true';
        return field.kind === 'select' ? input : value;
    }

    async function list() {
        const { data } = await getClient().fields();
        updateCatalog(data);
        return data;
    }

    async function catalog(back) {
        const fields = await list();
        showPanel(
            'Кастомные поля',
            fields.length
                ? `<div class="tag-catalog">${fields
                      .map(
                          (field) => `<div class="tag-row field-catalog-row">
            <div><strong>${escape(field.name)}</strong><small>${kinds[field.kind]}</small></div>
            <button type="button" class="icon-button" data-edit-field="${field.id}" aria-label="Редактировать поле ${escape(field.name)}">${icon('pen', 16)}</button>
            </div>`,
                      )
                      .join('')}</div>`
                : '<p>Добавь поля, которые хочешь хранить на карточках идей.</p>',
            {
                footer: `<button type="button" class="button secondary" data-new-field>Создать поле</button>
                    ${back ? '<button type="button" class="button secondary" data-back-fields>К значениям</button>' : ''}`,
            },
        );
        onClick('[data-new-field]', () => definition(null, back));
        onClick('[data-edit-field]', (button) =>
            definition(
                fields.find(({ id }) => id === Number(button.dataset.editField)),
                back,
            ),
        );
        if (back) onClick('[data-back-fields]', back);
    }

    function definition(field, back) {
        showPanel(
            field ? 'Переименовать поле' : 'Новое поле',
            `
            <label class="field">Название<input name="name" maxlength="50" required value="${escape(field?.name ?? '')}" placeholder="Например, длительность" /></label>
            ${
                field
                    ? `<p class="field-hint">Тип — ${kinds[field.kind]}.</p>`
                    : `
                <fieldset class="field field-choice-group" data-field-kind><legend class="field-label">Тип поля</legend>${choices('kind', Object.entries(kinds), 'text')}</fieldset>
                <label class="field" data-field-options hidden>Варианты выбора<textarea name="options" rows="4" maxlength="2200" placeholder="Один вариант на строку"></textarea></label>`
            }
        `,
            {
                submitLabel: field ? 'Сохранить название' : 'Создать поле',
                footer: `<button type="button" class="button secondary" data-field-catalog>К полям</button>
                ${field ? '<button type="button" class="button danger-text" data-delete-field>Удалить</button>' : ''}`,
                submit: async ({ name, kind, options }) => {
                    const api = getClient();
                    if (field) await api.renameField(field.id, name);
                    else {
                        const choices = kind === 'select' ? readOptions(options) : [];
                        if (kind === 'select' && !choices.length)
                            throw new Error('Добавь хотя бы один вариант выбора.');
                        await api.createField({ name, kind, options: choices });
                    }
                    if (back) await back();
                    else await catalog();
                },
            },
        );
        const options = dialog.querySelector('[data-field-options]');
        if (options) {
            const group = dialog.querySelector('[data-field-kind]');
            const selected = document.createElement('input');
            selected.type = 'hidden';
            selected.name = 'kind';
            selected.value = 'text';
            function selectKind(kind) {
                selected.value = kind;
                options.hidden = kind !== 'select';
                options.querySelector('textarea').required = kind === 'select';
            }
            if (
                useSharedPicker(group.querySelector('.field-choices'), null, {
                    options: kinds,
                    value: selected.value,
                    label: 'Тип поля',
                    onChange: selectKind,
                })
            )
                group.append(selected);
            else
                group
                    .querySelectorAll('[name=kind]')
                    .forEach((input) =>
                        input.addEventListener('change', () => selectKind(input.value)),
                    );
        }
        onClick('[data-field-catalog]', () => catalog(back));
        onClick('[data-delete-field]', () => {
            showPanel(
                'Удалить поле?',
                `<p>Поле «${escape(field.name)}» и его значения исчезнут из всех идей и материалов.</p>`,
                {
                    submitLabel: 'Удалить поле',
                    submitVariant: 'danger',
                    submit: async () => {
                        await getClient().deleteField(field.id);
                        if (back) await back();
                        else await catalog();
                    },
                },
            );
        });
    }

    function readInlineFields(form) {
        return [...dialog.querySelectorAll('[data-repeat-row]')].map(({ dataset }) => {
            const prefix = `draft-${dataset.repeatRow}`;
            const kind = form[`${prefix}-kind`];
            const definition = {
                name: form[`${prefix}-name`] || '',
                kind,
                options: kind === 'select' ? readOptions(form[`${prefix}-options`]) : [],
            };
            return {
                ...(dataset.editField && { fieldId: Number(dataset.editField) }),
                definition,
                value: decode(definition, form[`${prefix}-value`]),
            };
        });
    }

    function bindRepeater() {
        const addButton = dialog.querySelector('[data-add-field-row]');
        const rows = dialog.querySelector('.field-repeater-rows');
        let counter = 0;
        const reflectLimit = () => {
            addButton.disabled = rows.children.length >= maxNewFields;
        };
        function append(
            draft = { definition: { name: '', kind: 'text', options: [] }, value: null },
            target = rows,
        ) {
            if (target === rows && rows.children.length >= maxNewFields) return null;
            const key = ++counter;
            const prefix = `draft-${key}`;
            const { definition, value, fieldId } = draft;
            const heading = fieldId ? 'Редактирование поля' : 'Новое поле';
            target.insertAdjacentHTML(
                'beforeend',
                `<section class="field-repeat-row" data-repeat-row="${key}" ${fieldId ? `data-edit-field="${fieldId}"` : ''} aria-label="${heading}">
                <div class="field-repeat-heading"><strong>${heading}</strong>
                    <button type="button" class="icon-button" data-remove-row aria-label="${fieldId ? 'Отменить редактирование' : 'Убрать строку'}">${icon('close', 16)}</button>
                </div>
                <div class="field-repeat-main">
                    <label class="field"><span>Название</span><input name="${prefix}-name" value="${escape(definition.name)}" placeholder="Например, источник" maxlength="50" required /></label>
                    <div class="field"><span class="field-label">Тип</span>
                        <input type="hidden" name="${prefix}-kind" value="${definition.kind}" />
                        <details class="field-repeat-kind">
                            <summary><span data-kind-label>${kinds[definition.kind]}</span>${icon('chevron', 15)}</summary>
                            <div class="stage-options">${Object.entries(kinds)
                                .map(
                                    ([kind, label]) =>
                                        `<button type="button" class="stage-option sort-option" data-repeat-kind="${kind}" aria-pressed="${kind === definition.kind}"><span>${label}</span>${icon(propertyIcons[kind], 16)}</button>`,
                                )
                                .join('')}</div>
                        </details>
                    </div>
                </div>
                <label class="field" data-repeat-options ${definition.kind === 'select' ? '' : 'hidden'}>Варианты<textarea name="${prefix}-options" rows="2" maxlength="2200" placeholder="Один вариант на строку">${escape(definition.options.map((option) => (typeof option === 'string' ? option : option.label)).join('\n'))}</textarea></label>
                <div class="field" role="group" aria-labelledby="${prefix}-value-label">
                    <span id="${prefix}-value-label">Значение</span><div class="field-repeat-value"></div>
                </div>
            </section>`,
            );
            const row = target.lastElementChild;
            enhanceControls(row);
            const kindInput = row.querySelector('[type=hidden]');
            const kindMenu = row.querySelector('details');
            const optionsField = row.querySelector('[data-repeat-options]');
            const optionsInput = optionsField.querySelector('textarea');
            const valueRegion = row.querySelector('.field-repeat-value');
            const nameInput = row.querySelector('input[name$="-name"]');
            function renderValue(value) {
                const kind = kindInput.value;
                const options =
                    kind === 'select' ? [...new Set(readOptions(optionsInput.value))] : [];
                const compatible = kind !== 'select' || options.includes(value);
                valueRegion.innerHTML = valueInput(
                    { name: 'Значение нового поля', kind, options },
                    `${prefix}-value`,
                    compatible ? value : null,
                    'Пусто',
                );
                enhanceControls(valueRegion);
            }
            renderValue(definition.options.find((option) => option.id === value)?.label ?? value);
            optionsInput.required = definition.kind === 'select';
            optionsInput.addEventListener('input', () => {
                const selected = valueRegion.querySelector(':checked')?.value;
                renderValue(selected);
            });
            function setKind(kind) {
                if (kind === kindInput.value) return;
                kindInput.value = kind;
                optionsField.hidden = kind !== 'select';
                optionsInput.required = kind === 'select';
                renderValue(null);
            }
            if (
                !useSharedPicker(kindMenu, null, {
                    options: kinds,
                    value: definition.kind,
                    label: 'Тип поля',
                    onChange: setKind,
                })
            )
                kindMenu.addEventListener('click', (event) => {
                    const choice = event.target.closest('[data-repeat-kind]');
                    if (!choice) return;
                    const kind = choice.dataset.repeatKind;
                    if (kind !== kindInput.value) {
                        setKind(kind);
                        row.querySelector('[data-kind-label]').textContent = kinds[kind];
                        kindMenu
                            .querySelectorAll('[data-repeat-kind]')
                            .forEach((option) =>
                                option.setAttribute('aria-pressed', String(option === choice)),
                            );
                    }
                    kindMenu.open = false;
                    kindMenu.querySelector('summary').focus();
                });
            row.querySelector('[data-remove-row]').addEventListener('click', () => {
                row.remove();
                reflectLimit();
                if (fieldId) {
                    const item = target.closest('[data-property-id]');
                    item.querySelector('[data-property-overview]').hidden = false;
                    item.querySelector('[data-edit-property]').focus();
                } else addButton.focus();
            });
            reflectLimit();
            return nameInput;
        }
        addButton.addEventListener('click', () => append()?.focus());
        return append;
    }

    function propertyItem(field, value) {
        const label = escape(field.name);
        const selected =
            field.kind === 'select' ? field.options.find(({ id }) => id === value) : undefined;
        const display = escape(
            typeof value === 'boolean' ? (value ? 'Да' : 'Нет') : (selected?.label ?? value),
        );
        const preview = `<span class="property-value-text">${display}</span>`;
        const content =
            field.kind === 'link' && /^https?:\/\//i.test(value)
                ? `<a class="field-saved-link" href="${escape(value)}" target="_blank" rel="noopener noreferrer">${preview}${icon('link', 14)}</a>`
                : preview;
        return `<div class="property-item" data-property-id="${field.id}">
            <div class="property-row" data-property-overview>
                <div class="property-copy">
                    <div class="property-name">${label}</div>
                    ${value === undefined || value === null || value === '' ? '' : `<div class="property-value" title="${display}">${content}</div>`}
                </div>
                <div class="property-actions">
                    <button type="button" class="icon-button" data-edit-property title="Редактировать поле" aria-label="Редактировать поле ${label}">${icon('pen', 17)}</button>
                    <button type="button" class="icon-button" data-delete-property title="Удалить поле" aria-label="Удалить поле ${label}">${icon('trash', 17)}</button>
                </div>
            </div>
            <div class="property-edit" data-property-edit></div>
            <div class="property-confirm" data-property-confirm hidden>
                <p>Удалить «${label}» со всех идей и материалов после сохранения?</p>
                <button type="button" class="button secondary" data-cancel-delete>Отмена</button>
                <button type="button" class="button danger-text" data-confirm-delete>Удалить</button>
            </div>
            <div class="property-pending" data-property-pending hidden>
                <span>«${label}» будет удалено</span>
                <button type="button" class="button secondary" data-undo-delete>Вернуть</button>
            </div>
        </div>`;
    }

    function bindPropertyList(fields, current, append, drafts, deletedFieldIds) {
        for (const field of fields) {
            const item = dialog.querySelector(`[data-property-id="${field.id}"]`);
            const overview = item.querySelector('[data-property-overview]');
            const edit = item.querySelector('[data-property-edit]');
            const confirm = item.querySelector('[data-property-confirm]');
            const pending = item.querySelector('[data-property-pending]');
            const remove = (enabled) => {
                if (enabled) deletedFieldIds.add(field.id);
                else deletedFieldIds.delete(field.id);
                overview.hidden = enabled;
                pending.hidden = !enabled;
                confirm.hidden = true;
            };
            const stored = drafts.find(({ fieldId }) => fieldId === field.id);
            if (deletedFieldIds.has(field.id)) remove(true);
            else if (stored) {
                overview.hidden = true;
                append(stored, edit);
            }
            item.querySelector('[data-edit-property]').addEventListener('click', () => {
                if (edit.childElementCount) return;
                overview.hidden = true;
                confirm.hidden = true;
                append(
                    { fieldId: field.id, definition: field, value: current[field.id] ?? null },
                    edit,
                )?.focus();
            });
            item.querySelector('[data-delete-property]').addEventListener('click', () => {
                confirm.hidden = false;
                confirm.querySelector('[data-cancel-delete]').focus();
            });
            item.querySelector('[data-cancel-delete]').addEventListener('click', () => {
                confirm.hidden = true;
                item.querySelector('[data-delete-property]').focus();
            });
            item.querySelector('[data-confirm-delete]').addEventListener('click', () => {
                remove(true);
                item.querySelector('[data-undo-delete]').focus();
            });
            item.querySelector('[data-undo-delete]').addEventListener('click', () => {
                remove(false);
                item.querySelector('[data-delete-property]').focus();
            });
        }
    }

    async function values(record, onSave, scope = 'idea', drafts = [], deletedDrafts = []) {
        const fields = await list();
        const current = record.fields || {};
        const deletedFieldIds = new Set(
            deletedDrafts.filter((id) => fields.some((field) => field.id === id)),
        );
        showPanel(
            scope === 'attachment' ? 'Поля материала' : 'Поля идеи',
            `<div class="field-repeater">
                <button type="button" class="field-add-row" data-add-field-row>${icon('plus', 19)}<span>Добавить поле</span></button>
                <div class="field-repeater-rows"></div>
            </div>` +
                (fields.length
                    ? `<div class="property-list">${fields.map((field) => propertyItem(field, current[field.id])).join('')}</div>`
                    : ''),
            {
                footer: '<button type="button" class="button secondary" data-field-catalog>Настроить поля</button>',
                submit: async (form) => {
                    const inline = readInlineFields(form);
                    const newFields = inline.filter(({ fieldId }) => !fieldId);
                    const editedFields = inline.filter(({ fieldId }) => fieldId);
                    if (inline.length || deletedFieldIds.size) {
                        const edits = { editedFields, deletedFieldIds: [...deletedFieldIds] };
                        const api = getClient();
                        const saved =
                            scope === 'attachment'
                                ? await api.setAttachmentFields(
                                      record.ideaId,
                                      record.id,
                                      [],
                                      newFields,
                                      edits,
                                  )
                                : await api.setIdeaFields(record.id, [], newFields, edits);
                        await onSave(saved);
                    }
                },
            },
        );
        const append = bindRepeater();
        drafts.filter(({ fieldId }) => !fieldId).forEach((draft) => append(draft));
        bindPropertyList(fields, current, append, drafts, deletedFieldIds);
        onClick('[data-field-catalog]', () => {
            const form = new FormData(dialog.querySelector('form'));
            const inline = readInlineFields(Object.fromEntries(form));
            return catalog(() => values(record, onSave, scope, inline, [...deletedFieldIds]));
        });
    }

    async function filter(current) {
        const fields = await list();
        showDialog(
            'Фильтр по полю',
            `${metadataScopePicker(current?.query.fieldScope)}<div class="tag-catalog">
            <button type="button" class="tag-filter-choice" data-filter-field=""><span>Все значения</span>${current ? '' : icon('check', 17)}</button>
            ${fields
                .map(
                    (
                        field,
                    ) => `<button type="button" class="tag-filter-choice field-filter-choice" data-filter-field="${field.id}">
                <span><strong>${escape(field.name)}</strong><small>${kinds[field.kind]}</small></span>${current?.id === field.id ? icon('check', 17) : ''}
            </button>`,
                )
                .join('')}</div>
            ${fields.length ? '' : '<p>Создай поле в боковом меню, чтобы фильтровать идеи по его значениям.</p>'}`,
        );
        onClick('[data-filter-field]', (button) => {
            const fieldScope = dialog.querySelector('[name=metadataScope]:checked').value;
            const field = fields.find(({ id }) => id === Number(button.dataset.filterField));
            if (!field) {
                closeDialog();
                applyFilter(null);
                return;
            }
            const query = current?.id === field.id ? current.query : {};
            const range = field.kind === 'date' || field.kind === 'number';
            showDialog(
                `Фильтр — ${escape(field.name)}`,
                range
                    ? `<div class="field-range">
                <label class="field">От${valueInput(field, 'fieldMin', query.fieldMin)}</label>
                <label class="field">До${valueInput(field, 'fieldMax', query.fieldMax)}</label></div>
                <p class="field-note">Пустые границы найдут все идеи, где поле заполнено.</p>`
                    : `<fieldset class="field field-choice-group"><legend>${field.kind === 'text' || field.kind === 'link' ? 'Содержит' : 'Значение'}</legend>
                    ${valueInput(field, 'fieldValue', query.fieldValue, 'Любое заполненное')}</fieldset>`,
                {
                    submitLabel: 'Применить',
                    submit: async (form) => {
                        const query = { fieldId: field.id, fieldScope };
                        for (const [key, value] of Object.entries(form))
                            if (value.trim()) query[key] = value.trim();
                        if (
                            query.fieldMin &&
                            query.fieldMax &&
                            decode(field, query.fieldMin) > decode(field, query.fieldMax)
                        ) {
                            throw new Error('Значение «От» должно быть меньше или равно «До».');
                        }
                        closeDialog();
                        applyFilter({ id: field.id, name: field.name, query });
                    },
                },
            );
        });
    }

    return { catalog, values, filter };
}
