import type { Field, FieldDefinition, FieldValue } from '../../models/Idea.model';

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
    choices: string;
    raw: string;
};
type FieldErrors = Partial<Record<keyof FieldDraft, string>>;

export function fieldDraft(field?: Field, value?: FieldValue): FieldDraft {
    return {
        name: field?.name ?? '',
        kind: field?.kind ?? 'text',
        choices: field?.options.join('\n') ?? '',
        raw: value == null ? '' : String(value),
    };
}

export function fieldChoices(choices: string) {
    return choices
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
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
    const options = kind === 'select' ? fieldChoices(draft.choices) : [];
    const raw = draft.raw.trim();
    const errors: FieldErrors = {};
    let value: FieldValue = raw || null;

    if (!name) errors.name = 'Введи название поля.';
    if (kind === 'select') {
        if (!options.length) errors.choices = 'Добавь хотя бы один вариант.';
        else if (options.length > 30 || options.some((option) => option.length > 70)) {
            errors.choices = 'До 30 вариантов по 70 символов.';
        } else if (
            new Set(options.map((option) => option.normalize('NFKC').toLowerCase())).size !==
            options.length
        ) {
            errors.choices = 'Варианты должны отличаться.';
        }
        if (raw && !options.includes(raw)) errors.raw = 'Выбери значение из списка.';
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
