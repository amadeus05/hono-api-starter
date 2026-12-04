import { demoStudio } from './ideasApi';
import { studioHttp } from '../composables/useSession';
import type { Script, ScriptSnapshot, ScriptVersion } from '../models/Script.model';
import type { FieldChanges, FieldValue, Tag } from '../models/Idea.model';

export function createScriptsApi(ideaId: number, demo: boolean) {
    const collection = '/ideas/' + ideaId + '/scripts';
    const item = (id: number) => collection + '/' + id;
    const history = (id: number) => item(id) + '/versions';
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
        versions(id: number, signal?: AbortSignal): Promise<{ data: ScriptVersion[] }> {
            return demo
                ? demoStudio.versions(ideaId, id)
                : studioHttp.json(history(id), { signal });
        },
        version(id: number, versionId: number, signal?: AbortSignal): Promise<ScriptSnapshot> {
            return demo
                ? demoStudio.version(ideaId, id, versionId)
                : studioHttp.json(history(id) + '/' + versionId, { signal });
        },
        snapshot(id: number, json: { revision: number; label: string }): Promise<ScriptSnapshot> {
            return demo
                ? demoStudio.snapshot(ideaId, id, json)
                : studioHttp.json(history(id), { method: 'POST', json });
        },
        restore(id: number, versionId: number, revision: number): Promise<Script> {
            return demo
                ? demoStudio.restore(ideaId, id, versionId, { revision })
                : studioHttp.json(history(id) + '/' + versionId + '/restore', {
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
