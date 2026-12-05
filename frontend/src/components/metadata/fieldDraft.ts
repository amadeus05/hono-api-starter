import type { Field, FieldDefinition, FieldOption, FieldValue } from '../../models/Idea.model';

export const kindLabels: Record<Field['kind'], string> = {
    text: 'Текст',
    number: 'Число',
    date: 'Дата',
    boolean: 'Да / Нет',
    select: 'Выбор',
    link: 'Ссылка',
};

export type FieldDraft = {
    name: string;
    kind: Field['kind'];
    choices: FieldOption[];
    raw: string;
};
type FieldErrors = Partial<Record<keyof FieldDraft, string>>;

export function fieldDraft(field?: Field, value?: FieldValue): FieldDraft {
    return {
        name: field?.name ?? '',
        kind: field?.kind ?? 'text',
        choices: field?.options.map((option) => ({ ...option })) ?? [],
        raw: value == null ? '' : String(value),
    };
}

export function httpLink(text: string): boolean {
    return /^https?:\/\//i.test(text) && Boolean(URL.canParse(text));
}

export function parseField(draft: FieldDraft): {
    definition: FieldDefinition;
    value: FieldValue;
    errors: FieldErrors;
} {
    const { kind } = draft;
    const name = draft.name.trim();
    const options =
        kind === 'select'
            ? draft.choices.map(({ id, label }) => ({ id, label: label.trim() }))
            : [];
    const raw = draft.raw.trim();
    const errors: FieldErrors = {};
    let value: FieldValue = raw || null;

    if (!name) errors.name = 'Введи название поля.';
    if (kind === 'select') {
        if (!options.length) errors.choices = 'Добавь хотя бы один вариант.';
        else if (options.some(({ label }) => !label)) errors.choices = 'Заполни все варианты.';
        else if (options.length > 30 || options.some(({ label }) => label.length > 70)) {
            errors.choices = 'До 30 вариантов по 70 символов.';
        } else if (
            new Set(options.map(({ label }) => label.normalize('NFKC').toLowerCase())).size !==
            options.length
        ) {
            errors.choices = 'Варианты должны отличаться.';
        }
        if (raw && !options.some(({ id }) => id === raw)) errors.raw = 'Выбери значение из списка.';
    }
    if (raw && kind === 'number') {
        value = Number(raw);
        if (!Number.isFinite(value)) errors.raw = 'Введи число.';
    }
    if (raw && kind === 'boolean') value = raw === 'true';
    if (raw && kind === 'link' && !httpLink(raw))
        errors.raw = 'Введи ссылку с http:// или https://.';
    if (raw && kind === 'date') {
        const date = new Date(raw + 'T00:00:00Z');
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
            errors.raw = 'Введи корректную дату.';
        }
    }
    return { definition: { name, kind, options }, value, errors };
}
