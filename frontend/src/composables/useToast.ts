import { readonly, ref } from 'vue';
import type { ErrorText } from '../api/http';

export type ToastKind = 'success' | 'warning' | 'error' | 'info';
type ToastText = string | ErrorText;
type Toast = { id: number; kind: ToastKind; title: ToastText; description?: ToastText };

const entries = ref<Toast[]>([]);
let nextId = 0;

function notify(kind: ToastKind, title: ToastText, description?: ToastText) {
    entries.value = [...entries.value.slice(-3), { id: ++nextId, kind, title, description }];
}

export const toast = {
    success: (title: string, description?: string) => notify('success', title, description),
    warning: (title: string, description?: string) => notify('warning', title, description),
    error: (title: ToastText, description?: ToastText) => notify('error', title, description),
    info: (title: ToastText, description?: ToastText) => notify('info', title, description),
};

export function useToast() {
    return {
        entries: readonly(entries),
        dismiss: (id: number) => {
            entries.value = entries.value.filter((entry) => entry.id !== id);
        },
    };
}
