import { computed, ref } from 'vue';
import type { ZodIssue } from 'zod';
import { asApiError, type ErrorParams, type ErrorText } from '../api/http';
import { translateError } from '../format/apiErrors';

export type FormErrors = Record<string, string[]>;
type FormIssues = Record<string, ErrorText[]>;

function zodIssue(issue: ZodIssue): ErrorText {
    if (issue.code === 'too_small' || issue.code === 'too_big') {
        const minimum = issue.code === 'too_small';
        const params: ErrorParams = {
            [minimum ? 'min' : 'max']: Number(minimum ? issue.minimum : issue.maximum),
            kind: issue.origin,
            exact: issue.exact ?? false,
            inclusive: issue.inclusive ?? true,
        };
        const code =
            issue.origin === 'string'
                ? minimum
                    ? 'TOO_SHORT'
                    : 'TOO_LONG'
                : minimum
                  ? 'TOO_SMALL'
                  : 'TOO_BIG';
        return { code, params, message: issue.message };
    }
    if (issue.code === 'invalid_format' && issue.format === 'email')
        return { code: 'INVALID_EMAIL' };
    if (issue.code === 'invalid_format' && issue.format === 'url') return { code: 'INVALID_URL' };
    if (issue.code === 'invalid_value') return { code: 'INVALID_ENUM_VALUE' };
    return { code: issue.code.toUpperCase(), message: issue.message };
}

export function zodErrors(issues: readonly ZodIssue[]): FormIssues {
    const mapped: FormIssues = Object.create(null);
    for (const issue of issues)
        (mapped[issue.path.join('.') || 'root'] ??= []).push(zodIssue(issue));
    return mapped;
}

export function apiFieldErrors(
    failure: unknown,
    mapField: (field: string) => string = (field) => field,
): FormIssues {
    const mapped: FormIssues = Object.create(null);
    const error = asApiError(failure);
    if (!error || error.status !== 422) return mapped;
    const paths = new Set([...Object.keys(error.fieldErrors), ...Object.keys(error.errors)]);
    for (const path of paths) {
        const issues = error.fieldErrors[path] ?? [];
        const messages = error.errors[path] ?? [];
        const translated = issues.map((issue, index) => ({
            ...issue,
            message: issue.message || messages[index],
        }));
        const field = issues.some(({ code }) => code === 'MALFORMED_PAYLOAD')
            ? 'root'
            : mapField(path);
        (mapped[field] ??= []).push(
            ...translated,
            ...messages.slice(issues.length).map((message) => ({ message })),
        );
    }
    return mapped;
}

export function useFormErrors() {
    const issues = ref<FormIssues>({});
    const errors = computed<FormErrors>(() =>
        Object.fromEntries(
            Object.entries(issues.value).map(([field, entries]) => [
                field,
                entries.map((entry) => translateError(entry, 'INVALID_FIELD')),
            ]),
        ),
    );
    return { issues, errors, clearError: (field: string) => delete issues.value[field] };
}
