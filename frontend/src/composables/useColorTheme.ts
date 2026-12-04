import { computed, onMounted, onUnmounted, ref } from 'vue';

type Theme = 'light' | 'dark';
const storageKey = 'what-if-theme';

function storedTheme(value: string | null): Theme | undefined {
    if (value === 'light' || value === 'dark') return value;
}

function readPreference() {
    try {
        return storedTheme(localStorage.getItem(storageKey));
    } catch {
        return undefined;
    }
}

export function useColorTheme() {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const systemTheme = (): Theme => (system.matches ? 'dark' : 'light');
    let preference = readPreference();
    const theme = ref(preference ?? systemTheme());

    function apply(value: Theme) {
        theme.value = value;
        document.documentElement.dataset.theme = value;
        const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        if (color?.dataset[value]) color.content = color.dataset[value];
    }

    function toggleTheme() {
        preference = theme.value === 'dark' ? 'light' : 'dark';
        apply(preference);
        try {
            localStorage.setItem(storageKey, preference);
        } catch {
            // The selected theme still applies when the browser blocks storage.
        }
    }

    function updateSystemTheme() {
        if (!preference) apply(systemTheme());
    }

    function syncPreference(event: StorageEvent) {
        if (event.key !== storageKey && event.key !== null) return;
        preference = storedTheme(event.newValue);
        apply(preference ?? systemTheme());
    }

    onMounted(() => {
        apply(theme.value);
        system.addEventListener('change', updateSystemTheme);
        window.addEventListener('storage', syncPreference);
    });
    onUnmounted(() => {
        system.removeEventListener('change', updateSystemTheme);
        window.removeEventListener('storage', syncPreference);
    });

    return { isDark: computed(() => theme.value === 'dark'), toggleTheme };
}
