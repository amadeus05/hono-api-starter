import { readonly, ref, shallowRef } from 'vue';
import { ApiError, createHttpClient } from '../api/http';
import { withPageLoading } from './usePageLoader';
import { toast } from './useToast';

interface Profile {
    id: number;
    name: string;
}

const profile = shallowRef<Profile | null>(null);
const checking = ref(true);
const failure = ref('');
const anon = createHttpClient({ baseUrl: '/api/v1' });
const sessionHeaders = { 'X-Studio-Session': '1' };
let accessToken: string | null = null;
let sessionVersion = 0;
let refreshing: { version: number; request: Promise<string | null> } | undefined;

function refreshAccessToken() {
    const version = sessionVersion;
    if (refreshing?.version === version) return refreshing.request;

    const headers = new Headers(sessionHeaders);
    if (profile.value) headers.set('X-Studio-Account', String(profile.value.id));
    const request = anon
        .json<{ token: string | null }>('/auth/session', { method: 'POST', headers })
        .then(({ token }) => {
            if (sessionVersion !== version) return null;
            if (token) accessToken = token;
            return token;
        })
        .finally(() => {
            if (refreshing?.version === version) refreshing = undefined;
        });
    refreshing = { version, request };
    return request;
}

export const studioHttp = createHttpClient({
    baseUrl: '/api/v1',
    getToken: () => accessToken,
    getSessionVersion: () => sessionVersion,
    renewToken: (token) =>
        token === accessToken ? refreshAccessToken() : Promise.resolve(accessToken),
    onUnauthorized() {
        const hadProfile = Boolean(profile.value);
        sessionVersion++;
        accessToken = null;
        profile.value = null;
        if (hadProfile) toast.info({ code: 'SESSION_EXPIRED' }, { code: 'UNAUTHORIZED' });
    },
});

let pending: Promise<void> | undefined;

function checkSession() {
    if (pending) return pending;
    checking.value = true;
    failure.value = '';
    pending = withPageLoading(async () => {
        const version = sessionVersion;
        try {
            if (!accessToken && !(await refreshAccessToken())) return;
            const user = await studioHttp.json<Profile>('/users/me');
            if (sessionVersion === version) profile.value = user;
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
        headers: sessionHeaders,
        json: data,
    });
    const user = await anon.json<Profile>('/users/me', {
        headers: { Authorization: 'Bearer ' + token },
    });
    sessionVersion++;
    accessToken = token;
    profile.value = user;
    failure.value = '';
}

async function signOut() {
    await anon.empty('/auth/session', { method: 'DELETE', headers: sessionHeaders });
    sessionVersion++;
    accessToken = null;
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
