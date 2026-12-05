import { demoStudio } from './ideasApi';
import { studioHttp } from '../composables/useSession';
import type { Script, ScriptSnapshot, ScriptVersion } from '../models/Script.model';
import type { FieldChanges, FieldValue, Tag } from '../models/Idea.model';

export function createScriptsApi(ideaId: number, demo: boolean) {
    const collection = '/ideas/' + ideaId + '/scripts';
    const item = (id: number) => collection + '/' + id;
    const history = (id: number) => item(id) + '/versions';
    const snapshot = (id: number, versionId: number) => history(id) + '/' + versionId;
    return {
        list(signal?: AbortSignal): Promise<{ data: Script[] }> {
            return demo ? demoStudio.scripts(ideaId) : studioHttp.json(collection, { signal });
        },
        show(id: number, signal?: AbortSignal): Promise<Script> {
            return demo ? demoStudio.script(ideaId, id) : studioHttp.json(item(id), { signal });
        },
        setTags(id: number, tagIds: number[]): Promise<{ data: Tag[] }> {
            return demo
                ? demoStudio.setScriptTags(ideaId, id, tagIds)
                : studioHttp.json(item(id) + '/tags', { method: 'PUT', json: { tagIds } });
        },
        setFields(id: number, json: FieldChanges): Promise<{ data: Record<number, FieldValue> }> {
            return demo
                ? demoStudio.setScriptFields(ideaId, id, json.values, json.newFields, json)
                : studioHttp.json(item(id) + '/fields', { method: 'PUT', json });
        },
        create(json: { label: string; draftText?: string }): Promise<Script> {
            return demo
                ? demoStudio.createScript(ideaId, json)
                : studioHttp.json(collection, { method: 'POST', json });
        },
        save(
            id: number,
            json: { revision: number; draftText: string },
            signal?: AbortSignal,
        ): Promise<Script> {
            return demo
                ? demoStudio.save(ideaId, id, json)
                : studioHttp.json(item(id), { method: 'PATCH', json, signal });
        },
        rename(id: number, label: string): Promise<Pick<Script, 'id' | 'label'>> {
            return demo
                ? demoStudio.renameScript(ideaId, id, label)
                : studioHttp.json(item(id) + '/label', { method: 'PUT', json: { label } });
        },
        delete(id: number): Promise<void> {
            return demo
                ? demoStudio.deleteScript(ideaId, id)
                : studioHttp.empty(item(id), { method: 'DELETE' });
        },
        versions(id: number, signal?: AbortSignal): Promise<{ data: ScriptVersion[] }> {
            return demo
                ? demoStudio.versions(ideaId, id)
                : studioHttp.json(history(id), { signal });
        },
        version(id: number, versionId: number, signal?: AbortSignal): Promise<ScriptSnapshot> {
            return demo
                ? demoStudio.version(ideaId, id, versionId)
                : studioHttp.json(snapshot(id, versionId), { signal });
        },
        renameVersion(
            id: number,
            versionId: number,
            label: string,
        ): Promise<Pick<ScriptVersion, 'id' | 'label'>> {
            return demo
                ? demoStudio.renameVersion(ideaId, id, versionId, label)
                : studioHttp.json(snapshot(id, versionId), { method: 'PATCH', json: { label } });
        },
        deleteVersion(id: number, versionId: number): Promise<void> {
            return demo
                ? demoStudio.deleteVersion(ideaId, id, versionId)
                : studioHttp.empty(snapshot(id, versionId), { method: 'DELETE' });
        },
        snapshot(id: number, json: { revision: number; label: string }): Promise<ScriptSnapshot> {
            return demo
                ? demoStudio.snapshot(ideaId, id, json)
                : studioHttp.json(history(id), { method: 'POST', json });
        },
        restore(id: number, versionId: number, revision: number): Promise<Script> {
            return demo
                ? demoStudio.restore(ideaId, id, versionId, { revision })
                : studioHttp.json(snapshot(id, versionId) + '/restore', {
                      method: 'POST',
                      json: { revision },
                  });
        },
    };
}

export type ScriptsApi = ReturnType<typeof createScriptsApi>;

export function isRevisionConflict(error: unknown) {
    return error instanceof Error && 'status' in error && error.status === 409;
}
