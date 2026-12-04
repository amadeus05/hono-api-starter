import type { ZodIssue } from 'zod';
import type { FieldIssue } from '../api/http';

export type FormErrors = Record<string, string[]>;

export function zodErrors(issues: readonly ZodIssue[]): FormErrors {
    const mapped: FormErrors = Object.create(null);
    for (const issue of issues) (mapped[issue.path.join('.') || 'root'] ??= []).push(issue.message);
    return mapped;
}

export function issueMessage(issue: FieldIssue): string {
    if (typeof issue.message === 'string') return issue.message;
    if (issue.code === 'REQUIRED') return 'Заполните поле.';
    if (issue.code === 'TOO_SHORT') return 'Значение слишком короткое.';
    if (issue.code === 'TOO_LONG') return 'Значение слишком длинное.';
    return 'Проверьте значение поля.';
}

export function apiFieldErrors(
    fields: Record<string, FieldIssue[]>,
    mapField: (field: string) => string = (field) => field,
): FormErrors {
    const mapped: FormErrors = Object.create(null);
    for (const [path, issues] of Object.entries(fields)) {
        (mapped[mapField(path)] ??= []).push(...issues.map(issueMessage));
    }
    return mapped;
}
