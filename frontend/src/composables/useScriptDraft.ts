import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import type { ErrorText } from '../api/http';
import { isRevisionConflict, type ScriptsApi } from '../api/scriptsApi';
import { describeError, translateError } from '../format/apiErrors';
import type { Script } from '../models/Script.model';

type Recovery = { revision: number; text: string };

function readRecovery(key?: string): Recovery | undefined {
    if (!key) return;
    try {
        const entry = JSON.parse(sessionStorage.getItem(key) ?? 'null');
        if (entry && Number.isSafeInteger(entry.revision) && typeof entry.text === 'string')
            return entry;
    } catch {
        // The editor can still save to the API when browser storage is unavailable.
    }
}

export function useScriptDraft(script: Script, api: ScriptsApi, recoveryKey?: string) {
    const recovered = readRecovery(recoveryKey);
    const saved = shallowRef(script);
    const text = ref(recovered?.text ?? script.draftText);
    const revision = ref(recovered?.revision ?? script.revision);
    const dirty = computed(() => text.value !== saved.value.draftText);
    const conflict = ref(dirty.value && revision.value !== script.revision);
    const saving = ref(false);
    const saveError = ref<ErrorText>();
    const error = computed(() => (saveError.value ? translateError(saveError.value) : ''));
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Promise<boolean> | undefined;

    function storeDraft() {
        if (!recoveryKey) return;
        try {
            if (dirty.value || saving.value)
                sessionStorage.setItem(
                    recoveryKey,
                    JSON.stringify({ revision: revision.value, text: text.value }),
                );
            else sessionStorage.removeItem(recoveryKey);
        } catch {
            // Keep local state usable if storage is disabled or full.
        }
    }

    function handleError(failure: unknown) {
        conflict.value = isRevisionConflict(failure);
        saveError.value = conflict.value ? undefined : describeError(failure, 'SAVE_FAILED');
    }

    async function savePending(): Promise<boolean> {
        while (!request.signal.aborted && dirty.value && !conflict.value) {
            try {
                saved.value = await api.save(
                    script.id,
                    { draftText: text.value, revision: revision.value },
                    request.signal,
                );
                if (request.signal.aborted) return false;
                revision.value = saved.value.revision;
                storeDraft();
            } catch (failure) {
                if (!request.signal.aborted) handleError(failure);
                return false;
            }
        }
        return !request.signal.aborted && !conflict.value && !dirty.value;
    }

    function flush(): Promise<boolean> {
        clearTimeout(timer);
        if (pending) return pending;
        if (conflict.value || request.signal.aborted) return Promise.resolve(false);
        if (!dirty.value) return Promise.resolve(true);
        saving.value = true;
        saveError.value = undefined;
        pending = savePending().finally(() => {
            saving.value = false;
            pending = undefined;
            if (!request.signal.aborted) storeDraft();
        });
        return pending;
    }

    function schedule() {
        clearTimeout(timer);
        if (!conflict.value && dirty.value)
            timer = setTimeout(() => {
                void flush();
            }, 650);
    }

    function edit(value: string) {
        text.value = value;
        if (!dirty.value && !pending && !conflict.value) saveError.value = undefined;
        storeDraft();
        schedule();
    }

    function useServer(script: Script, keepText = false) {
        clearTimeout(timer);
        saved.value = script;
        if (!keepText) text.value = script.draftText;
        revision.value = script.revision;
        conflict.value = false;
        saveError.value = undefined;
        storeDraft();
    }

    if (dirty.value) schedule();
    else {
        revision.value = script.revision;
        storeDraft();
    }

    onScopeDispose(() => {
        clearTimeout(timer);
        request.abort();
    });

    return { text, revision, dirty, saving, conflict, error, edit, flush, handleError, useServer };
}
