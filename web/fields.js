import { icon } from './icons.js';

const kinds = {
    text: 'Текст',
    number: 'Число',
    date: 'Дата',
    boolean: 'Да / нет',
    select: 'Список',
    link: 'Ссылка',
};

const booleanOptions = [
    ['true', 'Да'],
    ['false', 'Нет'],
];
const displayValue = (value) => (typeof value === 'boolean' ? (value ? 'Да' : 'Нет') : value);

export function fieldSummary(fields, values, escape) {
    const filled = fields.filter(({ id }) => Object.hasOwn(values, id));
    if (!filled.length) return '';
    return `<dl class="field-summary">${filled
        .map((field) => {
            const value = escape(displayValue(values[field.id]));
            const link = field.kind === 'link' && /^https?:\/\//i.test(values[field.id]);
            const content = link
                ? `<a href="${value}" target="_blank" rel="noopener noreferrer">${value}</a>`
                : value;
            return `<div><dt>${escape(field.name)}</dt><dd>${content}</dd></div>`;
        })
        .join('')}</dl>`;
}

export function createFieldUI({
    dialog,
    showDialog,
    closeDialog,
    escape,
    getClient,
    updateCatalog,
    applyFilter,
    notify,
}) {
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
                    : field.options.map((label) => [label, label]);
            return choices(name, [['', emptyLabel], ...options], value);
        }
        const label =
            name === 'fieldMin' || name === 'fieldMax' ? '' : `aria-label="${escape(field.name)}"`;
        const type = field.kind === 'link' ? (name === 'fieldValue' ? 'text' : 'url') : field.kind;
        return `<input name="${name}" type="${type}" ${label} ${field.kind === 'number' ? 'step="any"' : ''} ${type === 'url' ? 'placeholder="https://…"' : ''} maxlength="1000" value="${escape(value ?? '')}" />`;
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
        showDialog(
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
        showDialog(
            field ? 'Переименовать поле' : 'Новое поле',
            `
            <label class="field">Название<input name="name" maxlength="50" required value="${escape(field?.name ?? '')}" placeholder="Например, длительность" /></label>
            ${
                field
                    ? `<p>Тип — ${kinds[field.kind]}.</p>`
                    : `
                <fieldset class="field field-choice-group"><legend>Тип поля</legend>${choices('kind', Object.entries(kinds), 'text')}</fieldset>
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
                        const choices =
                            kind === 'select'
                                ? options
                                      .split(/\r?\n/)
                                      .map((item) => item.trim())
                                      .filter(Boolean)
                                : [];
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
        if (options)
            dialog.querySelectorAll('[name=kind]').forEach((input) =>
                input.addEventListener('change', () => {
                    options.hidden = input.value !== 'select';
                    options.querySelector('textarea').required = input.value === 'select';
                }),
            );
        onClick('[data-field-catalog]', () => catalog(back));
        onClick('[data-delete-field]', () => {
            showDialog(
                'Удалить поле?',
                `<p>Поле «${escape(field.name)}» и его значения исчезнут из всех идей.</p>`,
                {
                    submitLabel: 'Удалить поле',
                    submit: async () => {
                        await getClient().deleteField(field.id);
                        if (back) await back();
                        else await catalog();
                    },
                },
            );
            dialog.querySelector('[type=submit]').classList.replace('primary', 'danger');
        });
    }

    async function values(idea, onSave, draft = idea.fields || {}) {
        const fields = await list();
        const current = idea.fields || {};
        showDialog(
            'Поля идеи',
            fields.length
                ? fields
                      .map(
                          (field) =>
                              `<fieldset class="field field-choice-group"><legend>${escape(field.name)}</legend>${valueInput(field, `field-${field.id}`, draft[field.id])}</fieldset>`,
                      )
                      .join('')
                : '<p>Создай поле, чтобы добавить значение в карточку.</p>',
            {
                footer: '<button type="button" class="button secondary" data-field-catalog>Настроить поля</button>',
                submit: fields.length
                    ? async (form) => {
                          const updates = fields
                              .map((field) => ({
                                  fieldId: field.id,
                                  value: decode(field, form[`field-${field.id}`]),
                              }))
                              .filter(({ fieldId, value }) => value !== (current[fieldId] ?? null));
                          if (updates.length)
                              onSave(await getClient().setIdeaFields(idea.id, updates));
                      }
                    : undefined,
            },
        );
        onClick('[data-field-catalog]', () => {
            const form = new FormData(dialog.querySelector('form'));
            const changes = Object.fromEntries(
                fields.map((field) => [field.id, decode(field, form.get(`field-${field.id}`))]),
            );
            return catalog(() => values(idea, onSave, changes));
        });
    }

    async function filter(current) {
        const fields = await list();
        showDialog(
            'Фильтр по полю',
            `<div class="tag-catalog">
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
                        const query = { fieldId: field.id };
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
