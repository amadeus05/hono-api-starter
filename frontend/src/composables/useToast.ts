import { readonly, ref } from 'vue';

export type ToastKind = 'success' | 'warning' | 'error' | 'info';
type Toast = { id: number; kind: ToastKind; title: string; description?: string };

const entries = ref<Toast[]>([]);
let nextId = 0;

function notify(kind: ToastKind, title: string, description?: string) {
    entries.value = [...entries.value.slice(-3), { id: ++nextId, kind, title, description }];
}

export const toast = {
    success: (title: string, description?: string) => notify('success', title, description),
    warning: (title: string, description?: string) => notify('warning', title, description),
    error: (title: string, description?: string) => notify('error', title, description),
    info: (title: string, description?: string) => notify('info', title, description),
};

export function useToast() {
    return {
        entries: readonly(entries),
        dismiss: (id: number) => {
            entries.value = entries.value.filter((entry) => entry.id !== id);
        },
    };
}
