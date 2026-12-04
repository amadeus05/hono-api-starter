import { readonly, ref } from 'vue';

const visible = ref(false);
let pending = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function startPageLoading() {
    if (++pending === 1)
        timer = setTimeout(() => {
            visible.value = true;
        }, 120);

    let finished = false;
    return () => {
        if (finished) return;
        finished = true;
        if (--pending === 0) {
            clearTimeout(timer);
            visible.value = false;
        }
    };
}

export async function withPageLoading<T>(operation: () => Promise<T>): Promise<T> {
    const stop = startPageLoading();
    try {
        return await operation();
    } finally {
        stop();
    }
}

export function usePageLoader() {
    return { visible: readonly(visible) };
}
