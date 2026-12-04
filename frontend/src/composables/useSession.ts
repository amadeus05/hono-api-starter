import { readonly, ref, shallowRef } from 'vue';
import { ApiError, createHttpClient } from '../api/http';
import { withPageLoading } from './usePageLoader';
import { toast } from './useToast';

interface Profile {
    id: number;
    name: string;
}

const tokenKey = 'what-if-token';
const profile = shallowRef<Profile | null>(null);
const checking = ref(true);
const failure = ref('');
const getToken = () => sessionStorage.getItem(tokenKey);
const anon = createHttpClient({ baseUrl: '/api/v1' });

export const studioHttp = createHttpClient({
    baseUrl: '/api/v1',
    getToken,
    onUnauthorized() {
        const hadProfile = Boolean(profile.value);
        sessionStorage.removeItem(tokenKey);
        profile.value = null;
        if (hadProfile) toast.info('Сеанс завершился', 'Войди, чтобы открыть личную библиотеку.');
    },
});

let pending: Promise<void> | undefined;

function checkSession() {
    if (pending) return pending;
    checking.value = true;
    failure.value = '';
    pending = withPageLoading(async () => {
        if (!getToken()) {
            profile.value = null;
            return;
        }
        try {
            profile.value = await studioHttp.json<Profile>('/users/me');
        } catch (error) {
            if (!(error instanceof ApiError && error.status === 401)) {
                failure.value = 'Не удалось проверить сеанс. Попробуй ещё раз.';
            }
        }
    }).finally(() => {
        checking.value = false;
        pending = undefined;
    });
    return pending;
}

async function signIn(
    mode: 'login' | 'register',
    data: { email: string; password: string; name?: string },
) {
    const { token } = await anon.json<{ token: string }>('/auth/' + mode, {
        method: 'POST',
        json: data,
    });
    const user = await anon.json<Profile>('/users/me', {
        headers: { Authorization: 'Bearer ' + token },
    });
    sessionStorage.setItem(tokenKey, token);
    profile.value = user;
    failure.value = '';
}

function signOut() {
    sessionStorage.removeItem(tokenKey);
    profile.value = null;
    failure.value = '';
}

export function useSession() {
    return {
        profile: readonly(profile),
        checking: readonly(checking),
        failure: readonly(failure),
        checkSession,
        signIn,
        signOut,
    };
}
