import { ApiError, type UploadProgress } from './http';
import { studioHttp } from '../composables/useSession';
import type { AnimationStore, AnimationVariant, AnimationVersion } from '../models/Animation.model';

export function createAnimationsApi(ideaId: number) {
    const collection = '/ideas/' + ideaId + '/animations';
    const versions = (id: number) => collection + '/' + id + '/versions';
    return {
        list(signal: AbortSignal): Promise<{ data: AnimationVariant[] }> {
            return studioHttp.json(collection, { signal });
        },
        create(json: AnimationStore): Promise<AnimationVariant> {
            return studioHttp.json(collection, { method: 'POST', json });
        },
        upload(
            id: number,
            file: File,
            note: string,
            onProgress: UploadProgress,
            signal: AbortSignal,
        ): Promise<AnimationVersion> {
            const query = new URLSearchParams({ name: file.name, note });
            return studioHttp.upload(versions(id) + '?' + query, file, onProgress, signal);
        },
        setCurrent(id: number, versionId: number): Promise<void> {
            return studioHttp.empty(versions(id) + '/' + versionId + '/current', { method: 'PUT' });
        },
    };
}

export type AnimationsApi = ReturnType<typeof createAnimationsApi>;

export function animationUploadError(error: unknown) {
    if (error instanceof ApiError) {
        if (error.status === 413) return 'HTML-файл должен быть не больше 20 МБ.';
        if (error.status === 415) return 'Файл не распознан как HTML.';
        if (error.status === 422) return 'Проверь имя файла и заметку.';
        if (error.status === 404) return 'Эта анимация недоступна.';
    }
    return 'Не удалось загрузить версию. Попробуй ещё раз.';
}
